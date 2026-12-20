package com.otofy.player

import android.content.ComponentName
import android.os.Handler
import android.os.Looper
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class OtofyPlayerModule : Module() {
    private val main = Handler(Looper.getMainLooper())
    private var controller: MediaController? = null
    private var generation = 0
    private var revision = 0
    private var visible = true
    private var connecting = false

    private val listener = object : Player.Listener {
        override fun onEvents(player: Player, events: Player.Events) = publish()
    }
    private val progress = Runnable { publish() }

    private fun publish() {
        main.removeCallbacks(progress)
        val player = controller ?: return
        if (!visible) return
        sendEvent("state", mapOf(
            "revision" to ++revision,
            "id" to player.currentMediaItem?.mediaId,
            "title" to player.mediaMetadata.title?.toString(),
            "playing" to player.isPlaying,
            "buffering" to (player.playbackState == Player.STATE_BUFFERING),
            "position" to player.currentPosition,
            "duration" to (player.duration.takeIf { it > 0L } ?: DemoQueue.DURATION_MS),
            "error" to player.playerError?.errorCodeName
        ))
        if (player.isPlaying) main.postDelayed(progress, 500)
    }

    private fun connect() {
        if (controller != null) return publish()
        if (connecting) return
        val context = requireNotNull(appContext.reactContext).applicationContext
        val token = SessionToken(context, ComponentName(context, PlaybackService::class.java))
        val current = ++generation
        connecting = true
        val future = MediaController.Builder(context, token)
            .setListener(object : MediaController.Listener {
                override fun onDisconnected(mediaController: MediaController) {
                    if (controller !== mediaController) return
                    controller = null
                    if (visible) sendEvent("failure", mapOf("message" to "Сервис отключён"))
                }
            }).buildAsync()
        future.addListener({
            val result = runCatching { future.get() }
            if (current != generation) {
                result.getOrNull()?.release()
            } else {
                connecting = false
                result.onSuccess {
                    controller = it
                    it.addListener(listener)
                    publish()
                }.onFailure {
                    sendEvent("failure", mapOf("message" to "Нет связи с аудиосервисом"))
                }
            }
        }, { task -> main.post(task) })
    }

    override fun definition() = ModuleDefinition {
        Name("OtofyPlayer")
        Events("state", "failure")
        AsyncFunction("connect") { connect() }.runOnQueue(Queues.MAIN)
        AsyncFunction("command") { action: String, value: Double ->
            val player = checkNotNull(controller) { "Плеер ещё не подключён" }
            when (action) {
                "play" -> {
                    if (player.playbackState == Player.STATE_ENDED) player.seekTo(0, 0)
                    if (player.playbackState == Player.STATE_IDLE) player.prepare()
                    player.play()
                }
                "pause" -> player.pause()
                "previous" -> player.seekToPrevious()
                "next" -> player.seekToNextMediaItem()
                "seek" -> player.seekTo(DemoQueue.resumePosition(value.toLong()))
                "select" -> {
                    val index = value.toInt()
                    require(index in DemoQueue.tracks.indices)
                    player.seekTo(index, 0)
                    player.prepare()
                    player.play()
                }
                else -> error("Unknown command")
            }
            publish()
        }.runOnQueue(Queues.MAIN)
        OnActivityEntersBackground { main.post { visible = false; main.removeCallbacks(progress) } }
        OnActivityEntersForeground { main.post { visible = true; connect() } }
        OnDestroy {
            main.post {
                generation++
                main.removeCallbacks(progress)
                controller?.removeListener(listener)
                controller?.release()
                controller = null
            }
        }
    }
}
