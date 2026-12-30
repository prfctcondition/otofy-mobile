package com.otofy.player

internal enum class Profile(val client: String, val number: String, val version: String, val agent: String) {
    VISIONOS("VISIONOS","101","1.02","Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15"),
    TV_EMBEDDED("TVHTML5_SIMPLY_EMBEDDED_PLAYER","85","2.0","Mozilla/5.0 (ChromiumStylePlatform) Cobalt/Version"),
    DIRECT_IOS("IOS","5","20.10.4","com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_2 like Mac OS X;)"),
    ANDROID_VR("ANDROID_VR","28","1.60.19","com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip"),
    IOS("IOS","5","20.10.4",DIRECT_IOS.agent)
}

internal class ClientHealth {
    private val failures = mutableMapOf<Profile,Int>()
    private val cooldown = mutableMapOf<Profile,Long>()
    private var preferred: Profile? = null
    private var until = 0L

    @Synchronized fun order(now: Long) = Profile.values().sortedWith(
        compareBy<Profile> { (cooldown[it] ?: 0L) > now }
            .thenByDescending { it == preferred && now < until })

    @Synchronized fun record(profile: Profile, success: Boolean, now: Long) {
        if (success) {
            preferred = profile
            until = now + 600_000
            cooldown.remove(profile)
            failures.remove(profile)
        } else if ((failures[profile] ?: 0) >= 1) {
            cooldown[profile] = now + 180_000
            failures.remove(profile)
            if (preferred == profile) preferred = null
        } else failures[profile] = 1
    }
}

internal enum class Denial { BOT, REGION, AGE, PRIVATE, LOGIN, UNAVAILABLE, OTHER }

internal fun denial(status: String, reason: String): Denial {
    val text = reason.lowercase()
    return when {
        listOf("not a bot","unusual traffic","automated queries","robot").any { it in text } -> Denial.BOT
        "private" in text -> Denial.PRIVATE
        "your country" in text || "your region" in text -> Denial.REGION
        status == "AGE_CHECK_REQUIRED" || "confirm your age" in text || "age-restricted" in text -> Denial.AGE
        status == "LOGIN_REQUIRED" -> Denial.LOGIN
        status == "UNPLAYABLE" -> Denial.UNAVAILABLE
        else -> Denial.OTHER
    }
}

internal fun allowAlternative(reasons: Collection<Denial>) =
    reasons.any { it in setOf(Denial.REGION, Denial.UNAVAILABLE, Denial.LOGIN, Denial.AGE) } &&
        reasons.none { it in setOf(Denial.BOT, Denial.PRIVATE) }

internal fun tryOtherCatalog(reasons: List<Denial>, dns: Boolean) =
    (dns || reasons.any { it in setOf(Denial.BOT, Denial.AGE, Denial.LOGIN, Denial.REGION, Denial.UNAVAILABLE) }) &&
        reasons.none { it == Denial.PRIVATE }

internal data class Song(val title: String, val artist: String, val durationMs: Long) {
    fun sameRecording(other: Song): Boolean {
        if (artist.isBlank() || artist.lowercase() in setOf("unknown artist","unknown","various artists","youtube")) return false
        val candidate = other.copy(title = other.title.removePrefix(other.artist + " - "))
        return words(artist) == words(candidate.artist) && words(title) == words(candidate.title) &&
            kotlin.math.abs(durationMs-other.durationMs) <= 5000 && matches(candidate)
    }

    private fun words(value: String) = value.lowercase().split(Regex("""[^\p{L}\p{N}]+""")).filter { it.isNotBlank() }.toSet()
    private fun similar(a: Set<String>, b: Set<String>, limit: Double) =
        a.isNotEmpty() && a.intersect(b).size >= maxOf(a.size,b.size) * limit

    fun matches(other: Song): Boolean {
        if (minOf(durationMs,other.durationMs) <= 1 || kotlin.math.abs(durationMs-other.durationMs) > 10_000) return false
        val versions = words("cover кавер karaoke караоке instrumental tutorial guitar piano acoustic slowed reverb sped nightcore 8d bass boosted remix ремикс live концерт")
        val a = words(title)
        val b = words(other.title)
        return a.intersect(versions) == b.intersect(versions) && similar(a,b,0.75) &&
            similar(words(artist),words(other.artist),0.60)
    }
}
