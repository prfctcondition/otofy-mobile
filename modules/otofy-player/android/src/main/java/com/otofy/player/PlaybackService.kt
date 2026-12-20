package com.otofy.player

import android.os.Handler
import android.os.Looper
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService

@UnstableApi
class PlaybackService : MediaSessionService() {
    private lateinit var session: MediaSession
    private val handler = Handler(Looper.getMainLooper())
    private val prefs by lazy { getSharedPreferences("demo_queue_v1", MODE_PRIVATE) }

    private val checkpoint = object : Runnable {
        override fun run() {
            if (session.player.isPlaying) {
                save()
                handler.postDelayed(this, 5000)
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        val player = ExoPlayer.Builder(this)
            .setAudioAttributes(AudioAttributes.DEFAULT, true)
            .setHandleAudioBecomingNoisy(true)
            .setWakeMode(C.WAKE_MODE_LOCAL)
            .build()
        session = MediaSession.Builder(this, player).build()
        val queue = DemoQueue.tracks.map { track ->
            MediaItem.Builder()
                .setMediaId(track.id)
                .setUri("asset:///" + track.id + ".wav")
                .setMediaMetadata(MediaMetadata.Builder()
                    .setTitle(track.title)
                    .setArtist("Otofy")
                    .setIsPlayable(true)
                    .build())
                .build()
        }
        // Keep a fresh process paused until the user explicitly presses Play.
        player.setMediaItems(queue, DemoQueue.resumeIndex(prefs.getString("id", null)),
            DemoQueue.resumePosition(prefs.getLong("position", 0)))
        player.addListener(object : Player.Listener {
            override fun onEvents(player: Player, events: Player.Events) {
                if (events.containsAny(Player.EVENT_IS_PLAYING_CHANGED, Player.EVENT_POSITION_DISCONTINUITY,
                        Player.EVENT_MEDIA_ITEM_TRANSITION, Player.EVENT_PLAYBACK_STATE_CHANGED)) {
                    handler.removeCallbacks(checkpoint)
                    save()
                    if (player.isPlaying) handler.postDelayed(checkpoint, 5000)
                }
            }
        })
    }

    private fun save() {
        val player = session.player
        val ended = player.playbackState == Player.STATE_ENDED
        prefs.edit()
            .putString("id", if (ended) null else player.currentMediaItem?.mediaId)
            .putLong("position", if (ended) 0 else player.currentPosition)
            .apply()
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? =
        session.takeIf { controllerInfo.isTrusted || controllerInfo.packageName == packageName }

    override fun onDestroy() {
        save()
        handler.removeCallbacksAndMessages(null)
        val player = session.player
        session.release()
        player.release()
        super.onDestroy()
    }
}
