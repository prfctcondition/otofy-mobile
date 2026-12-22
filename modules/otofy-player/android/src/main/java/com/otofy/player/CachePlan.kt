package com.otofy.player

import java.net.URI
import java.security.MessageDigest

internal object CachePlan {
    const val LIMIT = 512L * 1024 * 1024

    fun fingerprint(text: String) = MessageDigest.getInstance("SHA-256")
        .digest(text.toByteArray()).joinToString("") { "%02x".format(it) }

    fun complete(count: Int, available: (Int) -> Boolean) =
        count in 0..4096 && (0..count).all(available)

    data class Playlist(val body: String, val parts: List<String>, val variant: String)

    // Only finite audio playlists with independent segments. Persist synthetic URIs, never CDN tokens.
    fun playlist(base: String, text: String): Playlist? {
        if (!text.startsWith("#EXTM3U") || !text.contains("#EXT-X-ENDLIST")) return null
        val parts = mutableListOf<String>()
        val paths = StringBuilder()
        fun part(value: String): String {
            val url = URI(base).resolve(value)
            require(url.scheme == "https" && url.userInfo == null &&
                (url.host?.endsWith(".sndcdn.com") == true || url.host?.endsWith(".soundcloud.cloud") == true))
            parts.add(url.toString())
            paths.append(url.rawPath).append('\n')
            return "https://audio.invalid/" + parts.size
        }
        val clean = runCatching {
            text.lineSequence().map { it.trim() }.map { line ->
                when {
                    line.startsWith("#EXT-X-MAP:") -> {
                        val map = Regex("""#EXT-X-MAP:URI="([^"]+)"""").matchEntire(line) ?: error("map")
                        "#EXT-X-MAP:URI=\"" + part(map.groupValues[1]) + "\""
                    }
                    line.startsWith("#EXTINF:") -> line.substringBefore(',') + ","
                    line in listOf("#EXTM3U","#EXT-X-ENDLIST","#EXT-X-INDEPENDENT-SEGMENTS","#EXT-X-DISCONTINUITY","") -> line
                    line.matches(Regex("""#EXT-X-(VERSION|TARGETDURATION|MEDIA-SEQUENCE|PLAYLIST-TYPE):(\d+|VOD)""")) -> line
                    line.startsWith("#") -> error("unsupported playlist")
                    else -> part(line)
                }
            }.joinToString("\n")
        }.getOrNull() ?: return null
        if (parts.size !in 1..4096) return null
        return Playlist(clean,parts,fingerprint(paths.toString()+clean))
    }
}
