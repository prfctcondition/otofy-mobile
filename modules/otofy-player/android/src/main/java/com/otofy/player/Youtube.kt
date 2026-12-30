package com.otofy.player

import android.net.Uri
import android.os.SystemClock.elapsedRealtime as now
import androidx.media3.common.util.UnstableApi
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.SocketTimeoutException
import java.util.concurrent.*

@UnstableApi
internal object Youtube {
    private val http = AudioNetwork.client.newBuilder().cookieJar(CookieJar.NO_COOKIES)
        .connectTimeout(4,TimeUnit.SECONDS).callTimeout(6,TimeUnit.SECONDS)
        .followSslRedirects(false).build()
    private val workers = Executors.newFixedThreadPool(6)
    private val coordinators = Executors.newFixedThreadPool(3)
    private val validId = Regex("[A-Za-z0-9_-]{11}")
    private data class Visit(val token: String, val until: Long)
    private class Network {
        val visitors = ConcurrentHashMap<Profile,Visit>()
        val health = ClientHealth()
        val pending = ConcurrentHashMap<String,FutureTask<Link>>()
        val cache = object : LinkedHashMap<String,Link>(32,0.75f,true) {
            override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String,Link>) = size > 200
        }
    }
    private data class Link(val url: String, val profile: Profile, val expires: Long, val variant: String)
    @Volatile private var network = Network()

    fun invalidate(key: String?) {
        if (key == null) { network = Network(); return }
        if (!key.startsWith("YT:")) return
        val net = network
        val id = key.drop(3)
        net.pending.remove(id)
        synchronized(net.cache) { net.cache.remove(id) }?.let {
            net.visitors.remove(it.profile)
            net.health.record(it.profile,false,now())
        }
    }

    data class Audio(val uri: Uri, val hls: Boolean = false, val headers: Map<String,String> = emptyMap(),
                     val original: Boolean = true, val variant: String? = null)

    fun resolve(original: String, song: Song?): Audio {
        require(validId.matches(original))
        val net = network
        var exact = true
        val link = try { lookup(net,original) } catch (failure: ResolutionFailure) {
            exact = false
            if (song == null || song.durationMs <= 1 || song.title.isBlank() || song.artist.isBlank()) throw failure
            if (tryOtherCatalog(failure.reasons,playbackCause(failure).endsWith(" DNS"))) {
                val match = try { Streams.matchingStream(song) } catch (e: Exception) {
                    throw failure.extra("sc=" + label(e))
                } ?: throw failure.extra("sc=NO_MATCH")
                return Audio(match.first,match.second,original=false)
            }
            if (!allowAlternative(failure.reasons)) throw failure
            val next = try { alternative(original,song) } catch (e: Exception) {
                throw failure.extra("search=" + label(e))
            } ?: throw failure.extra("search=NO_MATCH")
            try { lookup(net,next) } catch (other: ResolutionFailure) {
                throw failure.extra("search=MATCH\n" + other.trace)
            }
        }
        return Audio(Uri.parse(link.url),headers=mapOf("User-Agent" to link.profile.agent),original=exact,variant=link.variant)
    }

    private fun lookup(net: Network, id: String): Link {
        synchronized(net.cache) { net.cache[id]?.takeIf { it.expires > now() }?.let { return it } }
        lateinit var task: FutureTask<Link>
        task = FutureTask {
            val link = race(net,id)
            synchronized(net.cache) {
                if (net.pending[id] === task) net.cache[id] = link
            }
            link
        }
        val work = net.pending.putIfAbsent(id,task) ?: task.also {
            coordinators.execute {
                try { it.run() } finally { net.pending.remove(id,it) }
            }
        }
        try { return work.get(16,TimeUnit.SECONDS) }
        catch (e: ExecutionException) { throw (e.cause as? IOException ?: IOException("Resolver",e.cause)) }
        catch (e: TimeoutException) { throw SocketTimeoutException() }
        catch (e: InterruptedException) { throw java.io.InterruptedIOException() }
    }


    private class RequestScope {
        @Volatile private var call: Call? = null
        @Volatile private var stopped = false
        fun cancel() { stopped = true; call?.cancel() }
        fun <T> send(request: Request, read: (Response) -> T): T {
            val active = http.newCall(request)
            call = active
            if (stopped || Thread.currentThread().isInterrupted) throw java.io.InterruptedIOException()
            return active.execute().use {
                if (!it.isSuccessful) throw CatalogHttp(it.code)
                read(it)
            }
        }
        fun text(request: Request) = send(request) { it.body?.string() ?: throw IOException() }
    }

    private data class Attempt(val profile: Profile, val link: Link?, val error: Exception?, val elapsed: Long, val fresh: Boolean)
    private fun label(error: Throwable) = playbackCause(error).replace("MEDIA3","FAILED") +
        (error.catalogStatus()?.let { " http=$it" } ?: "") +
        ((error as? StreamFailure)?.denial?.let { " reason=$it" } ?: "")

    private fun race(net: Network, id: String): Link {
        val order = net.health.order(now())
        val queue = ExecutorCompletionService<Attempt>(workers)
        val active = mutableMapOf<Profile,RequestScope>()
        val failed = mutableListOf<Attempt>()
        val start = now()
        var index = 0
        fun launch(profile: Profile = order[index++], fresh: Boolean = false) {
            val scope = RequestScope()
            active[profile] = scope
            queue.submit(Callable {
                val began = now()
                try {
                    val link = stream(scope,net,profile,id)
                    Attempt(profile,link,null,now()-began,fresh)
                } catch (e: Exception) { Attempt(profile,null,e,now()-began,fresh) }
            })
        }
        try {
            launch()
            while (active.isNotEmpty() || index < order.size) {
                val elapsed = now()-start
                if (elapsed >= 13_000) break
                val next = when (index) { 1 -> 700L; 3 -> 1800L; else -> 13_000L }
                if (index < order.size && (active.isEmpty() || elapsed >= next)) {
                    if (index == 1) launch()
                    launch()
                    continue
                }
                val result = queue.poll(next-elapsed,TimeUnit.MILLISECONDS)?.get() ?: continue
                active.remove(result.profile)
                result.link?.let {
                    net.health.record(result.profile,true,now())
                    return it
                }
                failed.add(result)
                if (result.profile == Profile.VISIONOS && !result.fresh &&
                    (result.error as? StreamFailure)?.stage == FailureStage.YT_PROBE &&
                    result.error.catalogStatus() == 403 && now()-start < 10_000) {
                    if (index == 1) { launch(); launch() }
                    launch(Profile.VISIONOS,true)
                    continue
                }
                net.health.record(result.profile,false,now())
                if (result.error?.catalogStatus() == 429) break
            }
            val trace = failed.map { "yt=" + it.profile + " ms=" + it.elapsed + " " + label(it.error!!) +
                (if (it.fresh) " fresh=true" else "") } +
                active.keys.map { "yt=$it CANCELLED" }
            val reasons = failed.mapNotNull { (it.error as? StreamFailure)?.denial }
            val errors = failed.mapNotNull { it.error }
            val cause = errors.firstOrNull { it.catalogStatus() == 429 }
                ?: errors.firstOrNull { it is StreamFailure && it.result != null }
                ?: errors.firstOrNull() ?: SocketTimeoutException()
            throw ResolutionFailure(cause,trace.joinToString("\n"),if (cause.catalogStatus()==429) emptyList() else reasons)
        } finally { active.values.forEach { it.cancel() } }
    }

    private fun JSONObject.post(url: String) = Request.Builder().url(url)
        .post(toString().toRequestBody("application/json".toMediaType()))

    private fun stream(scope: RequestScope, net: Network, profile: Profile, id: String): Link {
        val visitor = if (profile == Profile.DIRECT_IOS) null else {
            net.visitors[profile]?.takeIf { it.until > now() } ?: run {
                val raw = scope.text(Request.Builder().url("https://www.youtube.com/sw.js_data")
                    .header("User-Agent",Profile.VISIONOS.agent).build())
                val token = JSONArray(raw.substringAfter(")]}'")).getJSONArray(0)
                    .getJSONArray(2).getJSONArray(0).getJSONArray(0).getString(13)
                Visit(token,now()+600_000).also { net.visitors[profile] = it }
            }
        }
        val client = JSONObject().put("hl","en").put("clientName",profile.client)
            .put("clientVersion",profile.version).put("visitorData",visitor?.token)
        when (profile) {
            Profile.ANDROID_VR -> client.put("osName","Android").put("osVersion","12L").put("androidSdkVersion",32)
            Profile.IOS, Profile.DIRECT_IOS -> client.put("osName","iPhone").put("osVersion","18.2").put("deviceModel","iPhone16,2")
            else -> Unit
        }
        val context = JSONObject().put("client",client)
        if (profile == Profile.TV_EMBEDDED) {
            context.put("thirdParty", JSONObject().put("embedUrl", "https://www.youtube.com"))
        }
        val body = JSONObject().put("context",context).put("videoId",id)
            .put("contentCheckOk", true).put("racyCheckOk", true)
        val request = body
            .post("https://www.youtube.com/youtubei/v1/player?prettyPrint=false")
            .header("User-Agent",profile.agent).header("X-Youtube-Client-Name",profile.number)
            .header("X-Youtube-Client-Version",profile.version)
        if (visitor != null) request.header("X-Goog-Visitor-Id",visitor.token)
        if (profile == Profile.VISIONOS) request.header("Origin","https://www.youtube.com")
        val data = JSONObject(scope.text(request.build()))
        val state = data.optJSONObject("playabilityStatus")
        val status = state?.optString("status").orEmpty()
        if (status != "OK") throw StreamFailure(FailureStage.YT_PLAYER,status=status,
            denial=denial(status,state?.optString("reason").orEmpty()))
        if (data.optJSONObject("videoDetails")?.optString("videoId") != id) throw StreamFailure(FailureStage.YT_PLAYER)
        val formats = data.optJSONObject("streamingData")?.optJSONArray("adaptiveFormats") ?: JSONArray()
        val candidates = (0 until formats.length()).map { formats.getJSONObject(it) }
            .filter { it.optString("mimeType").startsWith("audio/") &&
                it.optString("url").startsWith("https://") &&
                Uri.parse(it.optString("url")).host?.endsWith(".googlevideo.com") == true }
            // Avoid the API 37 Opus decoder crash after long seeks.
            .filter { android.os.Build.VERSION.SDK_INT != 37 || it.optString("mimeType").startsWith("audio/mp4") }
            // Prefer Opus 251 (48kHz ~160kbps, matching OpenTune & Otofy Desktop) -> AAC 141 -> AAC 140 -> Opus 250 -> highest bitrate
            .sortedWith(
                compareByDescending<JSONObject> {
                    when (it.optInt("itag")) {
                        251 -> 5
                        141 -> 4
                        140 -> 3
                        250 -> 2
                        249 -> 1
                        else -> 0
                    }
                }.thenByDescending { it.optInt("bitrate") }
            )
        var error: IOException? = null
        for (format in candidates.take(3)) {
            val url = format.getString("url")
            try {
                scope.send(Request.Builder().url(url).header("Range","bytes=0-").header("User-Agent",profile.agent).build()) {
                    if (it.code !in listOf(200,206) || it.header("Content-Type")?.startsWith("audio/") != true) throw IOException()
                }
                val expiry = Uri.parse(url).getQueryParameter("expire")?.toLongOrNull()
                val ttl = expiry?.let { (it-System.currentTimeMillis()/1000-120).coerceIn(0L,2700L) } ?: 90L
                val variant = listOf("itag","contentLength","lastModified","mimeType")
                    .joinToString(":") { format.optString(it) }
                return Link(url,profile,now()+ttl*1000,CachePlan.fingerprint(variant))
            } catch (e: IOException) {
                error = e
                if (e.catalogStatus() == 429) break
                if (visitor != null && e.catalogStatus() in listOf(403,410)) net.visitors.remove(profile,visitor)
            }
        }
        throw StreamFailure(if (candidates.isEmpty()) FailureStage.YT_PLAYER else FailureStage.YT_PROBE,error)
    }

    private fun alternative(original: String, song: Song): String? {
        val client = JSONObject().put("clientName","WEB_REMIX").put("clientVersion","1.20250915.03.00").put("hl","en")
        val request = JSONObject().put("context",JSONObject().put("client",client))
            .put("query",song.title + " " + song.artist).put("params","EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D")
            .post("https://music.youtube.com/youtubei/v1/search?prettyPrint=false").build()
        return findSong(JSONObject(RequestScope().text(request)),original,song)
    }

    private fun findSong(node: Any?, original: String, song: Song): String? {
        if (node is JSONArray) {
            for (i in 0 until node.length()) findSong(node.opt(i),original,song)?.let { return it }
        }
        if (node !is JSONObject) return null
        val row = node.optJSONObject("musicResponsiveListItemRenderer")
        if (row == null) {
            for (key in node.keys()) findSong(node.opt(key),original,song)?.let { return it }
            return null
        }
        val id = row.optJSONObject("playlistItemData")?.optString("videoId")
            ?: row.optJSONObject("overlay")?.optJSONObject("musicItemThumbnailOverlayRenderer")
                ?.optJSONObject("content")?.optJSONObject("musicPlayButtonRenderer")?.optJSONObject("playNavigationEndpoint")
                ?.optJSONObject("watchEndpoint")?.optString("videoId") ?: return null
        if (!validId.matches(id) || id == original) return null
        fun column(type: String, index: Int): List<String> {
            val runs = row.optJSONArray(type+"Columns")?.optJSONObject(index)
                ?.optJSONObject("musicResponsiveListItem"+type.replaceFirstChar { it.uppercase() }+"ColumnRenderer")
                ?.optJSONObject("text")?.optJSONArray("runs") ?: return emptyList()
            return (0 until runs.length()).map { runs.optJSONObject(it)?.optString("text").orEmpty() }
        }
        val detail = column("flex",1)
        val clock = (column("fixed",0)+detail).firstOrNull { it.matches(Regex("""\d{1,3}(:[0-5]\d){1,2}""")) } ?: return null
        val duration = clock.split(':').fold(0L) { total,v -> total*60+v.toLong() }*1000
        val candidate = Song(column("flex",0).firstOrNull() ?: return null,detail.firstOrNull() ?: return null,duration)
        return id.takeIf { song.matches(candidate) }
    }
}
