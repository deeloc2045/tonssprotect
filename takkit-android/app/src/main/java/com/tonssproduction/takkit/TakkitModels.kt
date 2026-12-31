package com.tonssproduction.takkit

import androidx.compose.ui.graphics.Color

object TakkitColors {
    val BgCanvas = Color(0xFF0B0D12)
    val CardSurface = Color(0xFF13161F)
    val CardElevated = Color(0xFF181C28)
    val BorderSubtle = Color(0x1AFFFFFF)
    val AccentRed = Color(0xFFEAB308)
    val AccentRedBright = Color(0xFFFACC15)
    val Emerald = Color(0xFF10B981)
    val Amber = Color(0xFFF59E0B)
    val Cyan = Color(0xFF38BDF8)
    val TextPrimary = Color(0xFFF8FAFC)
    val TextSecondary = Color(0xFF94A3B8)
    val TextMuted = Color(0xFF64748B)
}

enum class TakkitNavTab(val label: String) {
    ACCUEIL("Accueil"),
    PROTECTIONS("Sécurité"),
    VPN("VPN"),
    OUTILS("Outils"),
    COMPTE("Compte")
}

enum class ProtectionSubTab(val label: String) {
    MENACES("Menaces"),
    QUARANTAINE("Quarantaine"),
    PARE_FEU("Pare-feu"),
    CONFIDENTIALITE("Privé")
}

data class ScanAlert(
    val id: String,
    val title: String,
    val detail: String,
    val path: String?,
    val severity: String,
    val category: String
)

data class QuarantineEntry(
    val originalPath: String,
    val quarantinePath: String,
    val fileName: String,
    val sizeHuman: String
)

data class PrivacyAppAudit(
    val appName: String,
    val packageName: String,
    val permissions: List<String>
)

data class SubscriptionState(
    val active: Boolean = true,
    val plan: String? = "trial",
    val daysRemaining: Int = 7,
    val email: String? = null
) {
    fun badgeLabel(): String {
        if (!active) return "Expiré"
        return when (plan) {
            "monthly" -> "Mensuel · ${daysRemaining}j"
            "yearly" -> "Annuel · ${daysRemaining}j"
            else -> "Essai · ${daysRemaining}j"
        }
    }
}

data class StorageStats(
    val totalHuman: String = "—",
    val freeHuman: String = "—",
    val usedFraction: Float = 0f,
    val ramFreeHuman: String = "—",
    val cacheHuman: String = "0 Ko",
    val cleanableCount: Int = 0
)

data class VpnNodeConfig(
    val region: String,
    val endpoint: String,
    val publicKey: String,
    val privateKey: String,
    val clientAddress: String,
    val dns: String
)

data class CloudSyncResult(
    val ok: Boolean,
    val threatsCount: Int,
    val subscription: SubscriptionState?,
    val wallpaperUrl: String?
)

val DEFAULT_VPN_REGIONS = listOf(
    "France — Paris",
    "Suisse — Zurich",
    "Sénégal — Dakar",
    "Canada — Montréal",
    "États-Unis — New York",
    "Japon — Tokyo"
)
