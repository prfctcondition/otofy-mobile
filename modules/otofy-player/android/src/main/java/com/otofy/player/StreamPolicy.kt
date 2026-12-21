package com.otofy.player

import java.io.IOException

internal class CatalogHttp(val code: Int) : IOException("HTTP $code")

internal object StreamPolicy {
    fun priority(protocol: String, aac: Boolean, preview: Boolean): Int = when {
        preview -> -1
        protocol == "progressive" -> 10
        protocol == "hls" -> if (aac) 8 else 0
        else -> -1
    }

    fun retryDelay(code: Int?, network: Boolean, attempted: Boolean): Long? = when {
        attempted -> null
        code == 429 -> 5000L
        code in setOf(401, 403, 410) || network -> 0L
        else -> null
    }
}
