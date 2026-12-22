package com.otofy.player

import android.net.TrafficStats
import android.os.Process
import android.os.SystemClock

// In memory only. Never accept arbitrary log messages, URLs, titles or account identifiers.
internal object NetworkReport {
    private val lines = ArrayDeque<String>()
    private var start = 0L
    private var bytes = 0L
    private var provider = ""
    private fun rx() = TrafficStats.getUidRxBytes(Process.myUid())

    @Synchronized fun begin(audioId: String?) {
        provider = when {
            audioId?.startsWith("YT:") == true -> "YT"
            audioId?.startsWith("SC:") == true -> "SC"
            else -> ""
        }
        start = SystemClock.elapsedRealtime()
        bytes = rx()
    }

    @Synchronized fun event(code: Int? = null) {
        if (provider.isEmpty() || start == 0L) return
        val traffic = if (bytes >= 0) "${(rx()-bytes).coerceAtLeast(0)/1024} KiB" else "—"
        val state = if (code == null) "PLAY" else "ERR $code"
        lines.addFirst("$provider · $state · ${SystemClock.elapsedRealtime()-start} ms · $traffic")
        if (lines.size > 12) lines.removeLast()
        start = 0L
    }

    @Synchronized fun report() = lines.joinToString("\n")

    @Synchronized fun cached(source: String) {
        lines.addFirst(if (source == "yt") "YT · CACHE" else "SC · CACHE")
        if (lines.size > 12) lines.removeLast()
    }
}
