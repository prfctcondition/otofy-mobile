package com.otofy.player

import androidx.media3.datasource.DefaultDataSource
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Network
import android.net.Uri
import android.app.PendingIntent
import android.content.Intent
import android.os.Bundle
import androidx.core.app.NotificationManagerCompat
import androidx.media3.session.CommandButton
import androidx.media3.session.DefaultMediaNotificationProvider
import android.os.Handler
import android.os.Looper
import androidx.media3.common.*
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionResult
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

@UnstableApi
class PlaybackService : MediaSessionService() {
    companion object {
        internal var active: PlaybackService? = null
            private set
    }
    private lateinit var session: MediaSession
    private val player get() = session.player
    private val handler = Handler(Looper.getMainLooper())
    private val prefs by lazy { getSharedPreferences("demo_queue_v1", MODE_PRIVATE) }
    private val order = QueueOrder()
    private var serial = 0
    private var lastPlayed = -1
    private var editing = false
    private var closing = false
    private var events = JSONArray()
    private fun loadEvents(): JSONArray =
        runCatching { JSONArray(prefs.getString("history", "[]")) }.getOrDefault(JSONArray())
    private data class Entry(val key: Int, val id: String, val title: String, val artist: String, val duration: Long, val audioId: String = id,
                             val cover: String = "", val album: String = "") {
        fun json() = JSONArray(listOf(key, id, title, artist, duration, audioId, cover, album))
    }
    private var rows = listOf<Entry>()
    private fun upgradeArtworkUrl(raw: String): String {
        if (raw.isBlank()) return raw
        var url = raw
        if (url.contains("lh3.googleusercontent.com") || url.contains("yt3.ggpht.com") || url.contains("googleusercontent.com")) {
            url = url.replace(Regex("=w\\d+-h\\d+[^&\\s]*"), "=w720-h720-l90-rj")
            url = url.replace(Regex("=s\\d+-c[^&\\s]*"), "=s720-c")
        } else if (url.contains("sndcdn.com")) {
            url = url.replace("-large.", "-t500x500.").replace("-t200x200.", "-t500x500.")
        } else if (url.contains("i.ytimg.com/vi/")) {
            url = url.replace("/default.jpg", "/hqdefault.jpg").replace("/mqdefault.jpg", "/hqdefault.jpg")
        }
        return url
    }

    private fun artwork(row: Entry): Uri? {
        val upgraded = upgradeArtworkUrl(row.cover)
        val uri = Uri.parse(upgraded)
        if (uri.scheme == "https" && uri.host != null) return uri
        if (uri.scheme == "file" && row.audioId.matches(Regex("[a-f0-9]{64}"))) {
            return Uri.fromFile(java.io.File(filesDir,"audio/" + row.audioId + ".jpg"))
        }
        if (row.id.matches(Regex("YT:[A-Za-z0-9_-]{11}"))) {
            return Uri.parse("https://i.ytimg.com/vi/" + row.id.drop(3) + "/sddefault.jpg")
        }
        return null
    }

    private fun media(row: Entry) = MediaItem.Builder().setMediaId(row.key.toString())
        .setUri(LocalAudio.uri(this, row.audioId)).setTag(Song(row.title,row.artist,row.duration))
        .setMediaMetadata(MediaMetadata.Builder().setTitle(row.title).setArtist(row.artist)
            .setArtworkUri(artwork(row)).setAlbumTitle(row.album.ifBlank { null })
            .setMediaType(MediaMetadata.MEDIA_TYPE_MUSIC).setIsPlayable(true).build()).build()

    private val musicAudioAttributes = AudioAttributes.Builder()
        .setUsage(C.USAGE_MEDIA)
        .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
        .build()

    private val processor = SoundProcessor()
    private var overlap: ExoPlayer? = null
    private var overlapId: String? = null
    private var blocked: String? = null
    private var stamp = 0L
    private var listening = ""
    private var elapsed = 0L

    private fun measure(force: Boolean = false) {
        val now = android.os.SystemClock.elapsedRealtime()
        if (stamp > 0) elapsed += now - stamp
        val current = if (player.isPlaying) rows.getOrNull(player.currentMediaItemIndex)?.id.orEmpty() else ""
        if ((force || current != listening || elapsed >= 30000) && elapsed > 0 && listening.isNotEmpty()) {
            record(listening, elapsed)
            elapsed = 0
        }
        stamp = if (current.isEmpty()) 0 else now
        listening = current
    }

    private fun record(id: String, ms: Long) {
        events.put(JSONObject().put("key", UUID.randomUUID().toString()).put("id", id)
            .put("time", System.currentTimeMillis()).put("ms", ms))
        while (events.length() > 1024) events.remove(0)
        prefs.edit().putString("history", events.toString()).apply()
    }

    internal fun configure(json: String) {
        processor.sound = Sound.parse(json)
        prefs.edit().putString("sound", json).apply()
        cancelOverlap()
        schedule()
    }
    internal fun spectrum(enabled: Boolean): List<Double> {
        processor.analyzing = enabled
        return if (enabled && player.isPlaying) processor.levels.toList() else List(10) { 0.0 }
    }
    internal fun flushTime() = measure(true)

    private fun cancelOverlap() {
        handler.removeCallbacks(fadeTick)
        overlap?.release()
        overlap = null
        overlapId = null
        if (player.volume != 1f) player.volume = 1f
    }

    private fun schedule() {
        handler.removeCallbacks(fadeTick)
        if (!player.isPlaying || processor.sound.fade == 0 || player.repeatMode == Player.REPEAT_MODE_ONE ||
            !player.hasNextMediaItem()) {
            if (overlap != null) cancelOverlap()
            return
        }
        handler.postDelayed(fadeTick, if (overlap == null) 300 else 50)
    }

    private val fadeTick = object : Runnable {
        override fun run() {
            if (!player.isPlaying || player.duration <= 0) {
                if (overlap != null || player.volume != 1f) cancelOverlap()
                return
            }
            val next = rows.getOrNull(player.nextMediaItemIndex)
            if (next == null) {
                if (overlap != null || player.volume != 1f) cancelOverlap()
                return
            }
            val nextDur = next.duration.takeIf { it > 0 } ?: 60_000L
            val length = minOf(processor.sound.fade * 1000L, player.duration / 2, nextDur / 2)
            val remaining = player.duration - player.currentPosition
            if (length >= 500 && remaining in 1..(length + 7500) && blocked != player.currentMediaItem?.mediaId) {
                val second = overlap ?: runCatching {
                    val source = DefaultDataSource.Factory(this@PlaybackService)
                    val effects = SoundProcessor().apply { sound = processor.sound }
                    ExoPlayer.Builder(this@PlaybackService, SoundRenderers(this@PlaybackService, effects))
                        .setLoadControl(DefaultLoadControl.Builder()
                            .setBufferDurationsMsForStreaming(30_000, 60_000, 1_500, 4_000)
                            .setPrioritizeTimeOverSizeThresholds(true)
                            .setBufferDurationsMsForLocalPlayback(5_000, 15_000, 150, 500)
                            .build())
                        .setMediaSourceFactory(CatalogFactory(applicationContext,DefaultMediaSourceFactory(source)
                            .setLoadErrorHandlingPolicy(CatalogLoadPolicy()), DefaultDataSource.Factory(this@PlaybackService)))
                        .setAudioAttributes(musicAudioAttributes, false)
                        .build().also {
                            overlap = it
                            overlapId = next.key.toString()
                            it.volume = 0f
                            it.setMediaItem(media(next))
                            it.prepare()
                        }
                }.getOrNull()
                if (second == null || second.playerError != null || next.key.toString() != overlapId) {
                    blocked = player.currentMediaItem?.mediaId
                    cancelOverlap()
                    return
                }
                if (remaining <= length && second.playbackState == Player.STATE_READY) {
                    if (!second.playWhenReady) second.play()
                    val fraction = (1f - remaining.toFloat() / length).coerceIn(0f, 1f)
                    val angle = fraction * (Math.PI / 2.0)
                    second.volume = kotlin.math.sin(angle).toFloat().coerceIn(0f, 1f)
                    player.volume = kotlin.math.cos(angle).toFloat().coerceIn(0f, 1f)
                } else if (second.playWhenReady) {
                    blocked = player.currentMediaItem?.mediaId
                    cancelOverlap()
                    return
                }
            } else if (overlap != null || player.volume != 1f) {
                cancelOverlap()
            }
            schedule()
        }
    }

    private val checkpoint = object : Runnable {
        override fun run() {
            if (player.isPlaying) {
                measure()
                save()
                handler.postDelayed(this, 5000)
            }
        }
    }

    private val networkManager by lazy { getSystemService(ConnectivityManager::class.java) }
    private var resumeKey: Int? = null
    internal var lastFailure: String? = null
        private set

    private fun networkSnapshot(): String = runCatching {
        val caps = networkManager.getNetworkCapabilities(networkManager.activeNetwork)
            ?: return@runCatching "network=none"
        "vpn=" + caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN) +
            " wifi=" + caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) +
            " mobile=" + caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) +
            " validated=" + caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
    }.getOrDefault("network=unknown")
    private val networkListener = object : ConnectivityManager.NetworkCallback() {
        override fun onLost(network: Network) { Streams.invalidate() }
        override fun onAvailable(network: Network) {
            Streams.invalidate()
            handler.post {
                if (active !== this@PlaybackService) return@post
                val key = resumeKey ?: return@post
                resumeKey = null
                if (player.currentMediaItem?.mediaId == key.toString() && player.playerError != null &&
                    player.playWhenReady) player.prepare()
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        events = loadEvents()
        val sources = DefaultDataSource.Factory(this)
        runCatching { processor.sound = Sound.parse(prefs.getString("sound","{}")!!) }
        val engine = ExoPlayer.Builder(this, SoundRenderers(this, processor))
            .setLoadControl(DefaultLoadControl.Builder()
                .setBufferDurationsMsForStreaming(60_000, 120_000, 1_800, 6_000)
                .setPrioritizeTimeOverSizeThresholds(true)
                .setBufferDurationsMsForLocalPlayback(5_000, 20_000, 150, 500)
                .setBackBuffer(15_000, true).build())
            .setMediaSourceFactory(CatalogFactory(applicationContext,DefaultMediaSourceFactory(sources)
                .setLoadErrorHandlingPolicy(CatalogLoadPolicy()), DefaultDataSource.Factory(this)))
            .setAudioAttributes(musicAudioAttributes, true)
            .setHandleAudioBecomingNoisy(true).setWakeMode(C.WAKE_MODE_LOCAL).build()
        engine.setPreloadConfiguration(ExoPlayer.PreloadConfiguration(5_000_000L))
        val scheme = when (packageName.substringAfterLast(".")) {
            "preview" -> "otofy-preview"
            "beta" -> "otofy-beta"
            else -> "otofy-dev"
        }
        val openPlayer = Intent(Intent.ACTION_VIEW, Uri.parse("$scheme:///player"))
            .setClassName(packageName, "$packageName.MainActivity")
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        val activity = PendingIntent.getActivity(this, 1, openPlayer,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val closeAction = SessionCommand("com.otofy.player.CLOSE", Bundle.EMPTY)
        val closeButton = CommandButton.Builder(CommandButton.ICON_UNDEFINED)
            .setCustomIconResId(android.R.drawable.ic_menu_close_clear_cancel)
            .setDisplayName("Close")
            .setSessionCommand(closeAction)
            .setSlots(CommandButton.SLOT_OVERFLOW, CommandButton.SLOT_FORWARD_SECONDARY)
            .build()
        setMediaNotificationProvider(DefaultMediaNotificationProvider.Builder(this).build().apply {
            setSmallIcon(R.drawable.otofy_notification)
        })
        session = MediaSession.Builder(this, engine)
            .setSessionActivity(activity)
            .setMediaButtonPreferences(listOf(closeButton))
            .setCallback(object : MediaSession.Callback {
                override fun onConnect(
                    session: MediaSession,
                    controller: MediaSession.ControllerInfo
                ): MediaSession.ConnectionResult {
                    val commands = MediaSession.ConnectionResult.DEFAULT_SESSION_COMMANDS
                        .buildUpon()
                        .add(closeAction)
                        .build()
                    return MediaSession.ConnectionResult.AcceptedResultBuilder(session)
                        .setAvailableSessionCommands(commands)
                        .setAvailablePlayerCommands(MediaSession.ConnectionResult.DEFAULT_PLAYER_COMMANDS)
                        .build()
                }

                override fun onCustomCommand(
                    session: MediaSession,
                    controller: MediaSession.ControllerInfo,
                    customCommand: SessionCommand,
                    args: Bundle
                ): ListenableFuture<SessionResult> {
                    if (customCommand.customAction == closeAction.customAction) {
                        closing = true
                        cancelOverlap()
                        measure(true)
                        save(true)
                        player.playWhenReady = false
                        player.pause()
                        player.stop()
                        runCatching { removeSession(session) }
                        runCatching { NotificationManagerCompat.from(this@PlaybackService).cancelAll() }
                        stopForeground(STOP_FOREGROUND_REMOVE)
                        handler.post {
                            runCatching { NotificationManagerCompat.from(this@PlaybackService).cancelAll() }
                            stopForeground(STOP_FOREGROUND_REMOVE)
                            stopSelf()
                        }
                        return Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
                    }
                    return super.onCustomCommand(session, controller, customCommand, args)
                }
            })
            .build()
        runCatching {
            val data = JSONObject(requireNotNull(prefs.getString("queue", null)))
            val list = data.getJSONArray("rows")
            rows = List(list.length()) { i ->
                val r = list.getJSONArray(i)
                Entry(r.getInt(0), r.getString(1), r.getString(2), r.getString(3), r.getLong(4), r.optString(5, r.getString(1)),
                    r.optString(6, ""), r.optString(7, ""))
            }.filterNot { it.audioId == "dawn" || it.audioId == "dusk" }
            val keys = rows.map { it.key }.toSet()
            require(rows.isNotEmpty() && keys.size == rows.size)
            serial = keys.max()
            fun ints(key: String) = data.getJSONArray(key).let { a -> List(a.length()) { a.getInt(it) } }
            order.original = ints("original").filter { it in keys }
            order.pending = ints("pending").filter { it in keys }
            order.shuffled = data.getBoolean("shuffle")
            val index = rows.indexOfFirst { it.key == prefs.getInt("current", -1) }.coerceAtLeast(0)
            player.setMediaItems(rows.map(::media), index,
                if (prefs.getInt("current", -1) in keys) prefs.getLong("position", 0).coerceIn(0, rows[index].duration - 1) else 0)
            player.repeatMode = prefs.getInt("repeat", 0).coerceIn(0, 2)
        }.onFailure {
            rows = emptyList()
            order.original = emptyList()
            order.shuffled = false
            order.pending = emptyList()
            player.clearMediaItems()
        }
        save(true)
        active = this
        networkManager.registerDefaultNetworkCallback(networkListener)
        player.addListener(object : Player.Listener {
            private var retriedKey: Int? = null

            override fun onPlayerError(error: PlaybackException) {
                val row = rows.getOrNull(player.currentMediaItemIndex)
                val code = error.catalogStatus()
                NetworkReport.event(code ?: error.errorCode)
                lastFailure = listOf(
                    "Otofy playback · " + packageName.substringAfterLast('.') + " " +
                        packageManager.getPackageInfo(packageName, 0).versionName + " · API " + android.os.Build.VERSION.SDK_INT,
                    "utcMs=" + System.currentTimeMillis() + " source=" + playbackSource(row?.audioId),
                    "media3=" + error.errorCodeName + " (" + error.errorCode + ") http=" + (code ?: "-"),
                    "cause=" + playbackCause(error) + " retry=" + (retriedKey != null && retriedKey == row?.key),
                    networkSnapshot(),
                    "positionMs=" + player.currentPosition + " bufferedMs=" + player.bufferedPosition
                ).joinToString("\n") + resolverTrace(error)
                if (row == null) return
                if (!row.audioId.startsWith("YT:") && !row.audioId.startsWith("SC:")) return
                Streams.invalidate(row.audioId)
                val dns = playbackCause(error).endsWith(" DNS")
                val networkError = dns || error.errorCode == PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_FAILED ||
                    error.errorCode == PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_TIMEOUT ||
                    networkManager.activeNetwork == null
                if (networkError) resumeKey = row.key
                if (networkManager.activeNetwork == null) return
                val delay = StreamPolicy.retryDelay(code,networkError,retriedKey == row.key)
                    ?.coerceAtLeast(if (dns) 1700L else 0L) ?: return
                retriedKey = row.key
                // Reopen the stable catalog URI at the same position, resolving a fresh stream once.
                handler.postDelayed({
                    if (active === this@PlaybackService && player.currentMediaItem?.mediaId == row.key.toString()
                        && player.playerError === error && player.playWhenReady) {
                        val position = player.currentPosition
                        player.seekTo(position)
                        player.prepare()
                    }
                }, delay)
            }

            override fun onPlaybackStateChanged(state: Int) {
                if (state == Player.STATE_BUFFERING) NetworkReport.begin(rows.getOrNull(player.currentMediaItemIndex)?.audioId)
                if (state == Player.STATE_READY) NetworkReport.event()
            }

            override fun onPositionDiscontinuity(oldPosition: Player.PositionInfo, newPosition: Player.PositionInfo, reason: Int) {
                if (reason == Player.DISCONTINUITY_REASON_SEEK) cancelOverlap()
            }

            override fun onMediaItemTransition(item: MediaItem?, reason: Int) {
                resumeKey = null
                retriedKey = null
                blocked = null
                val advance = if (reason == Player.MEDIA_ITEM_TRANSITION_REASON_AUTO && item?.mediaId == overlapId)
                    overlap?.currentPosition ?: 0L else 0L
                cancelOverlap()
                if (advance > 0L) player.seekTo(advance)
                if (reason == Player.MEDIA_ITEM_TRANSITION_REASON_REPEAT) lastPlayed = -1
            }
            override fun onEvents(player: Player, events: Player.Events) {
                if (player.isPlaying) resumeKey = null
                if (overlap == null && player.volume != 1f) player.volume = 1f
                if (!editing) changed()
            }
        })
    }

    private fun changed() {
        measure()
        schedule()
        val row = rows.getOrNull(player.currentMediaItemIndex) ?: return
        if (player.isPlaying && lastPlayed != row.key) {
            lastPlayed = row.key
            if (row.key in order.pending) order.pending = order.pending.dropWhile { it != row.key }.drop(1)
            record(row.id, 0)
        }
        handler.removeCallbacks(checkpoint)
        save()
        if (player.isPlaying) handler.postDelayed(checkpoint, 5000)
    }

    internal fun history() = events.toString()
    internal fun acknowledge(key: String) {
        val end = (0 until events.length()).indexOfFirst { events.getJSONObject(it).getString("key") == key }
        if (end < 0) return
        repeat(end + 1) { events.remove(0) }
        prefs.edit().putString("history", events.toString()).apply()
    }

    private fun save(queue: Boolean = false) {
        if (rows.isEmpty()) {
            prefs.edit().remove("queue").remove("current").remove("position").remove("id").apply()
            return
        }
        val ended = player.playbackState == Player.STATE_ENDED
        val row = rows.getOrNull(if (ended) 0 else player.currentMediaItemIndex) ?: return
        val edit = prefs.edit().putInt("current", row.key).putString("id", row.id)
            .putLong("position", if (ended) 0 else player.currentPosition).putInt("repeat", player.repeatMode)
        if (queue) {
            val array = JSONArray()
            rows.forEach { array.put(it.json()) }
            edit.putString("queue", JSONObject().put("rows", array).put("original", JSONArray(order.original))
                .put("pending", JSONArray(order.pending)).put("shuffle", order.shuffled).toString())
        }
        edit.apply()
    }

    internal var version = 0
    internal fun command(action: String, value: Long) {
        when (action) {
            "play" -> {
                closing = false
                if (session !in sessions) runCatching { addSession(session) }
                if (player.playbackState == Player.STATE_ENDED) player.seekTo(0, 0)
                if (player.playbackState == Player.STATE_IDLE) player.prepare()
                player.play()
            }
            "pause" -> {
                cancelOverlap()
                player.pause()
            }
            "previous" -> {
                cancelOverlap()
                player.seekToPrevious()
            }
            "next" -> {
                cancelOverlap()
                player.seekToNextMediaItem()
            }
            "seek" -> {
                cancelOverlap()
                player.seekTo(value.coerceAtLeast(0))
            }
            else -> error("Unknown command")
        }
    }

    internal fun snapshot(includeQueue: Boolean): Map<String, Any?> {
        val index = player.currentMediaItemIndex
        val current = rows.getOrNull(index)
        val isPlaying = player.isPlaying || (player.playWhenReady && player.playerError == null &&
            player.playbackState != Player.STATE_ENDED && player.playbackState != Player.STATE_IDLE)
        val data = mutableMapOf<String, Any?>("id" to (current?.id ?: ""), "index" to index,
            "playing" to isPlaying, "buffering" to (player.playbackState == Player.STATE_BUFFERING),
            "position" to player.currentPosition, "duration" to (player.duration.takeIf { it > 0 } ?: current?.duration ?: 1L),
            "error" to player.playerError?.errorCodeName, "shuffle" to order.shuffled,
            "repeat" to player.repeatMode, "pendingHistory" to (events.length() > 0))
        if (includeQueue) data["queue"] = rows.map { mapOf("key" to it.key, "id" to it.id) }
        return data
    }

    // Keep ExoPlayer in the exact order displayed by the UI. Reorder only
    // upcoming items on shuffle, so media keys and preloading use this order too.
    internal fun edit(action: String, key: Int, songs: List<Map<String, Any>>) {
        val input = songs.map { Entry(++serial, it["id"] as String, it["title"] as String,
            it["artist"] as String, (it["duration"] as Number).toLong(), it["audioId"] as? String ?: it["id"] as String,
            it["cover"] as? String ?: "", it["album"] as? String ?: "") }
        val index = player.currentMediaItemIndex
        val at = rows.indexOfFirst { it.key == key }
        val keys = rows.map { it.key }
        cancelOverlap()
        measure(true)
        editing = true
        try {
            when (action) {
                "bind" -> {
                    val local = input.single()
                    require(local.audioId.matches(Regex("[a-f0-9]{64}")))
                    val position = player.currentPosition
                    rows = rows.map { if (it.id == local.id) it.copy(audioId=local.audioId) else it }
                    rows.forEachIndexed { i,row ->
                        if (row.id == local.id) {
                            player.replaceMediaItem(i,media(row))
                            if (i == index) player.seekTo(i,position.coerceAtLeast(0))
                        }
                    }
                }
                "profile" -> {
                    lastFailure = null
                    Streams.invalidate()
                    player.pause()
                    player.stop()
                    events = JSONArray()
                    prefs.edit().remove("history").apply()
                    rows = emptyList()
                    order.original = rows.map { it.key }
                    order.pending = emptyList()
                    order.shuffled = false
                    player.clearMediaItems()
                }
                "set", "mix" -> {
                    closing = false
                    if (session !in sessions) runCatching { addSession(session) }
                    require(key in input.indices)
                    order.original = input.map { it.key }
                    order.pending = emptyList()
                    order.shuffled = action == "mix"
                    rows = if (order.shuffled) input.shuffled() else input
                    player.setMediaItems(rows.map(::media), if (order.shuffled) 0 else key, 0)
                    player.prepare()
                    player.play()
                }
                "soon", "append" -> {
                    val soon = action == "soon"
                    val pos = if (keys.isEmpty()) 0 else order.insert(keys, index, soon)
                    rows = rows.toMutableList().apply { addAll(pos, input) }
                    val added = input.map { it.key }
                    order.original = order.original + added
                    if (soon && keys.isNotEmpty()) order.pending = keys.subList(index + 1, pos) + added
                    player.addMediaItems(pos, input.map(::media))
                }
                "jump" -> {
                    closing = false
                    if (session !in sessions) runCatching { addSession(session) }
                    require(at >= 0)
                    player.seekTo(at, 0)
                    player.prepare()
                    player.play()
                }
                "up", "down" -> {
                    val dest = at + if (action == "up") -1 else 1
                    require(at >= 0 && dest in rows.indices)
                    rows = rows.toMutableList().apply { add(dest, removeAt(at)) }
                    order.pending = emptyList()
                    order.original = rows.map { it.key }
                    player.moveMediaItem(at, dest)
                }
                "remove", "clear" -> {
                    val start = if (action == "clear") index + 1 else at
                    val end = if (action == "clear") rows.size else at + 1
                    require(start >= 0 && end - start < rows.size)
                    val removed = keys.subList(start, end).toSet()
                    rows = rows.filterNot { it.key in removed }
                    order.original = order.original.filterNot { it in removed }
                    order.pending = order.pending.filterNot { it in removed }
                    player.removeMediaItems(start, end)
                }
                "shuffle" -> {
                    val byKey = rows.associateBy { it.key }
                    rows = order.reorder(keys, index).map { byKey.getValue(it) }
                    player.replaceMediaItems(index + 1, rows.size, rows.drop(index + 1).map(::media))
                }
                "repeat" -> player.repeatMode = when (player.repeatMode) {
                    Player.REPEAT_MODE_OFF -> Player.REPEAT_MODE_ALL
                    Player.REPEAT_MODE_ALL -> Player.REPEAT_MODE_ONE
                    else -> Player.REPEAT_MODE_OFF
                }
                else -> error("Unknown operation")
            }
            version++
            save(true)
        } finally {
            editing = false
            changed()
        }
    }

    override fun onUpdateNotification(session: MediaSession, startInForegroundRequired: Boolean) {
        if (closing) return
        super.onUpdateNotification(session, startInForegroundRequired)
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? =
        session.takeIf { controllerInfo.isTrusted || controllerInfo.packageName == packageName }

    override fun onDestroy() {
        Streams.invalidate()
        measure(true)
        cancelOverlap()
        active = null
        networkManager.unregisterNetworkCallback(networkListener)
        save(true)
        handler.removeCallbacksAndMessages(null)
        val engine = player
        session.release()
        engine.release()
        super.onDestroy()
    }
}
