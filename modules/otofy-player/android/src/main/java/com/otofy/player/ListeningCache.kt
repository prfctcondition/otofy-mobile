package com.otofy.player

import android.content.Context
import android.net.Uri
import android.util.Base64
import androidx.media3.common.util.UnstableApi
import androidx.media3.database.StandaloneDatabaseProvider
import androidx.media3.datasource.*
import androidx.media3.datasource.cache.*
import okhttp3.Request
import java.io.File
import java.io.IOException

@UnstableApi
internal object ListeningCache {
    @Volatile private var instance: SimpleCache? = null

    private fun open(context: Context): SimpleCache = instance ?: synchronized(this) {
        instance ?: SimpleCache(File(context.cacheDir,"listening-v1"),
            LeastRecentlyUsedCacheEvictor(CachePlan.LIMIT), StandaloneDatabaseProvider(context.applicationContext))
            .also { instance = it }
    }

    fun size(context: Context, clear: Boolean): Long {
        val cache = open(context)
        if (clear) cache.keys.forEach { cache.removeResource(it) }
        return cache.cacheSpace
    }

    data class Source(val factory: DataSource.Factory, val hls: Boolean)

    // Called on the catalog worker, before any provider, DNS or signed URL request.
    fun prepare(context: Context, stable: Uri, data: DataSource.Factory, resolve: () -> Youtube.Audio): Source {
        val cache = runCatching { open(context).also { it.checkInitialization() } }.getOrNull()
        val prefix = stable.toString() + "|"
        val hit = cache?.let { store ->
            store.keys.firstOrNull { key ->
                if (!key.startsWith(prefix) || !key.endsWith(":0")) return@firstOrNull false
                val count = key.substringAfterLast('|').substringBefore(':').toIntOrNull() ?: return@firstOrNull false
                CachePlan.complete(count) { i ->
                    val part = key.dropLast(1) + i
                    val length = ContentMetadata.getContentLength(store.getContentMetadata(part))
                    length > 0 && store.isCached(part,0,length)
                }
            }
        }
        if (hit != null) {
            NetworkReport.cached(stable.host.orEmpty())
            return Source(factory(cache,hit.dropLast(1),null),!hit.endsWith("|0:0"))
        }

        val audio = resolve()
        val playlist = if (cache != null && audio.hls && audio.original) runCatching {
            AudioNetwork.client.newCall(Request.Builder().url(audio.uri.toString()).build()).execute().use {
                if (!it.isSuccessful) return@use null
                CachePlan.playlist(it.request.url.toString(),it.body?.string().orEmpty())
            }
        }.getOrNull() else null
        if (cache == null || !audio.original || (audio.hls && playlist == null)) {
            return Source(ResolvingDataSource.Factory(data) { spec ->
                if (spec.uri == stable) spec.withUri(audio.uri).withAdditionalHeaders(audio.headers) else spec
            },audio.hls)
        }

        val variant = playlist?.variant ?: audio.variant ?: CachePlan.fingerprint(audio.uri.path.orEmpty())
        val key = prefix + variant + "|" + (playlist?.parts?.size ?: 0) + ":"
        val root = if (playlist == null) audio.uri else Uri.parse("data:application/vnd.apple.mpegurl;base64," +
            Base64.encodeToString(playlist.body.toByteArray(),Base64.NO_WRAP))
        val upstream = ResolvingDataSource.Factory(data,object : ResolvingDataSource.Resolver {
            override fun resolveDataSpec(spec: DataSpec): DataSpec {
                val url = if (spec.uri == stable) root else {
                    val index = spec.uri.lastPathSegment?.toIntOrNull() ?: throw IOException("Missing segment")
                    Uri.parse(playlist?.parts?.getOrNull(index-1) ?: throw IOException("Invalid segment"))
                }
                return spec.withUri(url).withAdditionalHeaders(audio.headers)
            }
            override fun resolveReportedUri(uri: Uri): Uri = stable
        })
        return Source(factory(cache,key,upstream),audio.hls)
    }

    private fun factory(cache: SimpleCache, key: String, upstream: DataSource.Factory?): DataSource.Factory {
        val disk = CacheDataSource.Factory().setCache(cache)
            .setCacheKeyFactory { spec -> key + if (spec.uri.host == "audio.invalid") spec.uri.lastPathSegment else "0" }
            .setFlags(CacheDataSource.FLAG_IGNORE_CACHE_ON_ERROR)
            .setUpstreamDataSourceFactory(upstream)
        if (upstream != null) disk.setCacheWriteDataSinkFactory(
            CacheDataSink.Factory().setCache(cache).setFragmentSize(2L*1024*1024))
        return ResolvingDataSource.Factory(disk) { spec ->
            spec.buildUpon().setFlags(spec.flags or DataSpec.FLAG_ALLOW_CACHE_FRAGMENTATION).build()
        }
    }
}
