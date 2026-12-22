package com.otofy.player

import android.os.Handler
import android.os.Looper
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.Timeline
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.ResolvingDataSource
import androidx.media3.datasource.TransferListener
import androidx.media3.exoplayer.source.*
import androidx.media3.exoplayer.upstream.Allocator
import androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy
import androidx.media3.exoplayer.upstream.LoadErrorHandlingPolicy
import androidx.media3.datasource.HttpDataSource
import androidx.media3.common.C
import java.io.IOException
import java.util.concurrent.Executors
import java.util.concurrent.Future

internal fun Throwable.catalogStatus(): Int? = generateSequence(this) { it.cause }
    .mapNotNull { when (it) {
        is HttpDataSource.InvalidResponseCodeException -> it.responseCode
        is CatalogHttp -> it.code
        else -> null
    } }.firstOrNull()

// Let the service refresh the catalog link once, instead of retrying a stale CDN URL.
@UnstableApi
internal class CatalogLoadPolicy : DefaultLoadErrorHandlingPolicy() {
    override fun getRetryDelayMsFor(loadErrorInfo: LoadErrorHandlingPolicy.LoadErrorInfo): Long {
        if (resolverTrace(loadErrorInfo.exception).isNotEmpty()) return C.TIME_UNSET
        val code = loadErrorInfo.exception.catalogStatus()
        if (StreamPolicy.retryDelay(code,false,false) != null) return C.TIME_UNSET
        return super.getRetryDelayMsFor(loadErrorInfo)
    }
}

@UnstableApi
internal class CatalogFactory(private val base: MediaSource.Factory, private val data: DataSource.Factory) :
    MediaSource.Factory by base {
    override fun createMediaSource(item: MediaItem): MediaSource {
        val uri = item.localConfiguration?.uri
        if (uri?.scheme != "otofy") return base.createMediaSource(item)
        if (uri.host != "sc" && uri.host != "yt") return base.createMediaSource(item)
        return CatalogSource(item, data)
    }
}

// Select the protocol during preparation (including preload). Keep signed URLs out of MediaItems.
@UnstableApi
private class CatalogSource(private val item: MediaItem, private val data: DataSource.Factory) :
    CompositeMediaSource<Int>() {
    companion object { private val pool = Executors.newFixedThreadPool(3) }
    private var child: MediaSource? = null
    private var failure: IOException? = null
    private var task: Future<*>? = null
    private var generation = 0

    override fun getMediaItem() = item

    override fun prepareSourceInternal(listener: TransferListener?) {
        super.prepareSourceInternal(listener)
        val serial = ++generation
        val handler = Handler(Looper.myLooper()!!)
        val stable = item.localConfiguration!!.uri
        task = pool.submit {
            val result = runCatching {
                val id = requireNotNull(stable.lastPathSegment)
                if (stable.host == "yt") Youtube.resolve(id,item.localConfiguration?.tag as? Song)
                else Streams.soundCloud(id).let { Youtube.Audio(it.first,it.second) }
            }
            handler.post {
                if (serial != generation) return@post
                val stream = result.getOrElse {
                    failure = if (stable.host == "yt") it as? IOException ?: StreamFailure(FailureStage.YT_RESOLVE,it)
                        else StreamFailure(FailureStage.SC_RESOLVE, it)
                    return@post
                }
                val resolver = ResolvingDataSource.Factory(data) { spec ->
                    if (spec.uri == stable) spec.withUri(stream.uri).withAdditionalHeaders(stream.headers) else spec
                }
                val source = DefaultMediaSourceFactory(resolver).setLoadErrorHandlingPolicy(CatalogLoadPolicy()).createMediaSource(
                    item.buildUpon().setMimeType(if (stream.hls) MimeTypes.APPLICATION_M3U8 else MimeTypes.AUDIO_MPEG).build())
                child = source
                prepareChildSource(0, source)
            }
        }
    }

    override fun maybeThrowSourceInfoRefreshError() {
        failure?.let { throw it }
        super.maybeThrowSourceInfoRefreshError()
    }
    override fun onChildSourceInfoRefreshed(id: Int, source: MediaSource, timeline: Timeline) = refreshSourceInfo(timeline)
    override fun createPeriod(id: MediaSource.MediaPeriodId, allocator: Allocator, startPositionUs: Long) =
        checkNotNull(child).createPeriod(id, allocator, startPositionUs)
    override fun releasePeriod(period: MediaPeriod) = checkNotNull(child).releasePeriod(period)
    override fun releaseSourceInternal() {
        generation++
        task?.cancel(true)
        task = null
        super.releaseSourceInternal()
        child = null
        failure = null
    }
}
