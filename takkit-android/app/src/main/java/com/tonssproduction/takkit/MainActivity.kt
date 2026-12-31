package com.tonssproduction.takkit

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas as AndroidCanvas
import android.graphics.Color as AndroidColor
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.PowerManager
import android.provider.Settings
import androidx.core.content.ContextCompat
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        @Suppress("DEPRECATION")
        run {
            window.statusBarColor = AndroidColor.parseColor("#0B0D12")
            window.navigationBarColor = AndroidColor.parseColor("#0B0D12")
        }
        setContent {
            TakkitTheme {
                TakkitMainScreen()
            }
        }
    }
}

@Composable
fun TakkitTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = darkColorScheme(
            primary = TakkitColors.AccentRed,
            background = TakkitColors.BgCanvas,
            surface = TakkitColors.CardSurface,
            onPrimary = Color(0xFF0B0D12),
            onBackground = TakkitColors.TextPrimary,
            onSurface = TakkitColors.TextPrimary
        ),
        content = content
    )
}

@Composable
fun TakkitMainScreen() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val prefs = remember { context.getSharedPreferences("takkit_prefs", Context.MODE_PRIVATE) }

    var activeTab by remember { mutableStateOf(TakkitNavTab.ACCUEIL) }
    var protectionSubTab by remember { mutableStateOf(ProtectionSubTab.MENACES) }
    var showAssistant by remember { mutableStateOf(false) }

    // État principal
    var isScanning by remember { mutableStateOf(false) }
    var scanProgress by remember { mutableIntStateOf(0) }
    var scanStatusLabel by remember { mutableStateOf("En attente") }
    var scannedCount by remember { mutableIntStateOf(0) }
    var lastScanLabel by remember { mutableStateOf("En attente") }
    var alerts by remember { mutableStateOf<List<ScanAlert>>(emptyList()) }
    var quarantineItems by remember { mutableStateOf(TakkitBackend.listQuarantine(context)) }
    var privacyApps by remember { mutableStateOf<List<PrivacyAppAudit>>(emptyList()) }
    var privacyLoading by remember { mutableStateOf(false) }

    var strictFirewall by remember { mutableStateOf(prefs.getBoolean("strict_firewall", true)) }
    var backgroundProtection by remember { mutableStateOf(prefs.getBoolean("bg_protection", true)) }
    var scanFrequency by remember { mutableStateOf(prefs.getString("scan_freq", "Quotidien") ?: "Quotidien") }

    // Abonnement & Cloud
    var savedEmail by remember { mutableStateOf(prefs.getString("email", null)) }
    var subscription by remember {
        mutableStateOf(
            SubscriptionState(
                active = true,
                plan = prefs.getString("plan", "trial"),
                daysRemaining = prefs.getInt("days_remaining", 7),
                email = savedEmail
            )
        )
    }
    var cloudSynced by remember { mutableStateOf(false) }
    var signatureCount by remember { mutableIntStateOf(1) }
    var storageStats by remember { mutableStateOf(TakkitBackend.getStorageStats(context)) }
    var toolsMessage by remember { mutableStateOf<String?>(null) }
    var wallpaperBitmap by remember { mutableStateOf<ImageBitmap?>(null) }

    // VPN WireGuard
    var vpnConnected by remember { mutableStateOf(false) }
    val vpnManager = remember {
        TakkitVpnManager(context) { isUp -> vpnConnected = isUp }
    }
    var vpnRegions by remember { mutableStateOf(DEFAULT_VPN_REGIONS) }
    var selectedRegion by remember { mutableStateOf(DEFAULT_VPN_REGIONS.first()) }
    var killSwitch by remember { mutableStateOf(true) }
    var vpnConnecting by remember { mutableStateOf(false) }
    var vpnIpText by remember { mutableStateOf("Adresse locale visible") }
    var vpnStatusMessage by remember { mutableStateOf<String?>(null) }
    var pendingWgConfig by remember { mutableStateOf<VpnNodeConfig?>(null) }

    fun connectTunnelWithConfig(cfg: VpnNodeConfig) {
        scope.launch {
            vpnConnecting = true
            vpnStatusMessage = null
            val res = withContext(Dispatchers.IO) {
                try {
                    vpnManager.connect(cfg)
                    Result.success(cfg)
                } catch (e: Exception) {
                    Result.failure(e)
                }
            }
            vpnConnecting = false
            res.onSuccess {
                vpnConnected = true
                vpnIpText = it.clientAddress.substringBefore("/")
                vpnStatusMessage = "Tunnel chiffré actif via ${it.region} (vérification du handshake...)"
                kotlinx.coroutines.delay(3000)
                val stats = withContext(Dispatchers.IO) { vpnManager.getTunnelStats() }
                vpnStatusMessage = if (stats.rxBytes > 0L) {
                    "Tunnel actif via ${it.region} · Reçu ${stats.rxBytes / 1024} Ko / Envoyé ${stats.txBytes / 1024} Ko"
                } else {
                    "Tunnel monté (${it.endpoint}) mais aucune réponse du serveur VPS (RX: 0 o). Vérifiez le port UDP 51820, le NAT/ip_forward et la clé peer sur le VPS."
                }
            }.onFailure { err ->
                vpnConnected = false
                val msg = err.message?.takeIf { m -> m.isNotBlank() } ?: err.javaClass.simpleName
                vpnStatusMessage = "Erreur tunnel : $msg"
            }
        }
    }

    val vpnPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val cfg = pendingWgConfig
        pendingWgConfig = null
        if (result.resultCode == android.app.Activity.RESULT_OK && cfg != null) {
            connectTunnelWithConfig(cfg)
        } else {
            vpnConnecting = false
            vpnStatusMessage = "Autorisation VPN annulée."
        }
    }

    val runtimePermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { _ ->
        if (backgroundProtection) {
            runCatching { TakkitProtectionService.start(context.applicationContext) }
        }
    }

    // Synchro initiale TonssBase + régions VPN + service arrière-plan + permissions
    LaunchedEffect(Unit) {
        val permsToAsk = buildList {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                add(Manifest.permission.POST_NOTIFICATIONS)
                add(Manifest.permission.READ_MEDIA_IMAGES)
                add(Manifest.permission.READ_MEDIA_VIDEO)
                add(Manifest.permission.READ_MEDIA_AUDIO)
            } else {
                add(Manifest.permission.READ_EXTERNAL_STORAGE)
            }
        }.filter {
            ContextCompat.checkSelfPermission(context, it) != PackageManager.PERMISSION_GRANTED
        }

        if (permsToAsk.isNotEmpty()) {
            runtimePermLauncher.launch(permsToAsk.toTypedArray())
        } else if (backgroundProtection) {
            runCatching { TakkitProtectionService.start(context.applicationContext) }
        }

        withContext(Dispatchers.IO) {
            val cachedWp = prefs.getString("soc_wallpaper_url", "") ?: ""
            if (cachedWp.isNotBlank()) {
                wallpaperBitmap = TakkitBackend.loadWallpaperBitmap(cachedWp)
            }
            vpnRegions = TakkitBackend.fetchVpnRegions()
            if (vpnRegions.isNotEmpty() && !vpnRegions.contains(selectedRegion)) {
                selectedRegion = vpnRegions.first()
            }
            val syncRes = TakkitBackend.syncWithCloud(
                context = context,
                email = savedEmail,
                scannedCount = scannedCount,
                threatsFound = alerts.size,
                strictFirewall = strictFirewall,
                backgroundMode = backgroundProtection
            )
            cloudSynced = syncRes.ok
            if (syncRes.threatsCount > 0) signatureCount = syncRes.threatsCount
            if (syncRes.subscription != null) {
                subscription = syncRes.subscription
                prefs.edit()
                    .putString("plan", syncRes.subscription.plan ?: "trial")
                    .putInt("days_remaining", syncRes.subscription.daysRemaining)
                    .apply()
            }
            val wpUrl = syncRes.wallpaperUrl
            if (!wpUrl.isNullOrBlank()) {
                prefs.edit().putString("soc_wallpaper_url", wpUrl).apply()
                wallpaperBitmap = TakkitBackend.loadWallpaperBitmap(wpUrl)
            } else if (syncRes.ok) {
                prefs.edit().remove("soc_wallpaper_url").apply()
                wallpaperBitmap = null
            }
        }
    }

    fun startScan(fullScan: Boolean) {
        if (isScanning) return
        scope.launch {
            isScanning = true
            scanProgress = 5
            scanStatusLabel = "Initialisation..."
            val (total, found) = withContext(Dispatchers.IO) {
                TakkitBackend.runDeviceScan(context, fullScan, savedEmail) { pct, msg ->
                    scanProgress = pct
                    scanStatusLabel = msg
                }
            }
            scannedCount = total
            alerts = found
            lastScanLabel = if (found.isEmpty()) "Propre ($total éléments)" else "${found.size} alerte(s)"
            isScanning = false
        }
    }

    Scaffold(
        containerColor = TakkitColors.BgCanvas,
        bottomBar = {
            NavigationBar(
                containerColor = TakkitColors.CardSurface,
                tonalElevation = 0.dp,
                modifier = Modifier
                    .fillMaxWidth()
                    .border(width = 1.dp, color = TakkitColors.BorderSubtle)
            ) {
                TakkitNavTab.entries.forEach { tab ->
                    val selected = activeTab == tab
                    val icon = when (tab) {
                        TakkitNavTab.ACCUEIL -> Icons.Rounded.Home
                        TakkitNavTab.PROTECTIONS -> Icons.Rounded.Shield
                        TakkitNavTab.VPN -> Icons.Rounded.VpnLock
                        TakkitNavTab.OUTILS -> Icons.Rounded.Build
                        TakkitNavTab.COMPTE -> Icons.Rounded.Person
                    }
                    NavigationBarItem(
                        selected = selected,
                        onClick = { activeTab = tab },
                        icon = {
                            Icon(
                                imageVector = icon,
                                contentDescription = tab.label,
                                modifier = Modifier.size(21.dp)
                            )
                        },
                        label = {
                            Text(
                                text = tab.label,
                                fontSize = 11.sp,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                        },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = TakkitColors.AccentRedBright,
                            selectedTextColor = TakkitColors.AccentRedBright,
                            unselectedIconColor = TakkitColors.TextSecondary,
                            unselectedTextColor = TakkitColors.TextSecondary,
                            indicatorColor = TakkitColors.AccentRed.copy(alpha = 0.16f)
                        )
                    )
                }
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        listOf(Color(0xFF141122), TakkitColors.BgCanvas, TakkitColors.BgCanvas)
                    )
                )
                .padding(innerPadding)
        ) {
            wallpaperBitmap?.let { bmp ->
                Image(
                    bitmap = bmp,
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize()
                )
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(TakkitColors.BgCanvas.copy(alpha = 0.74f))
                )
            }
            when (activeTab) {
                TakkitNavTab.ACCUEIL -> AccueilScreen(
                    isProtected = alerts.isEmpty(),
                    alertsCount = alerts.size,
                    subscription = subscription,
                    isScanning = isScanning,
                    scanProgress = scanProgress,
                    scanStatusLabel = scanStatusLabel,
                    lastScanLabel = lastScanLabel,
                    scannedCount = scannedCount,
                    strictFirewall = strictFirewall,
                    backgroundProtection = backgroundProtection,
                    scanFrequency = scanFrequency,
                    onOpenAssistant = { showAssistant = true },
                    onStartQuickScan = { startScan(fullScan = false) },
                    onToggleFirewall = {
                        strictFirewall = it
                        prefs.edit().putBoolean("strict_firewall", it).apply()
                    },
                    onToggleBackground = {
                        backgroundProtection = it
                        prefs.edit().putBoolean("bg_protection", it).apply()
                        runCatching {
                            if (it) TakkitProtectionService.start(context.applicationContext)
                            else TakkitProtectionService.stop(context.applicationContext)
                        }
                    },
                    onSelectFrequency = {
                        scanFrequency = it
                        prefs.edit().putString("scan_freq", it).apply()
                    }
                )

                TakkitNavTab.PROTECTIONS -> ProtectionsScreen(
                    subTab = protectionSubTab,
                    onSelectSubTab = {
                        protectionSubTab = it
                        if (it == ProtectionSubTab.CONFIDENTIALITE && privacyApps.isEmpty() && !privacyLoading) {
                            scope.launch {
                                privacyLoading = true
                                privacyApps = withContext(Dispatchers.IO) {
                                    TakkitBackend.auditPrivacyApps(context)
                                }
                                privacyLoading = false
                            }
                        }
                    },
                    isScanning = isScanning,
                    alerts = alerts,
                    quarantineItems = quarantineItems,
                    strictFirewall = strictFirewall,
                    privacyApps = privacyApps,
                    privacyLoading = privacyLoading,
                    onQuickScan = { startScan(fullScan = false) },
                    onFullScan = { startScan(fullScan = true) },
                    onQuarantineAlert = { alert ->
                        alert.path?.let { p ->
                            scope.launch {
                                withContext(Dispatchers.IO) { TakkitBackend.quarantineFile(context, p) }
                                alerts = alerts.filterNot { it.id == alert.id }
                                quarantineItems = TakkitBackend.listQuarantine(context)
                            }
                        }
                    },
                    onRestoreQuarantine = { item ->
                        scope.launch {
                            withContext(Dispatchers.IO) { TakkitBackend.restoreQuarantine(context, item) }
                            quarantineItems = TakkitBackend.listQuarantine(context)
                        }
                    },
                    onDeleteQuarantine = { item ->
                        scope.launch {
                            withContext(Dispatchers.IO) { TakkitBackend.deleteQuarantine(context, item) }
                            quarantineItems = TakkitBackend.listQuarantine(context)
                        }
                    },
                    onToggleFirewall = {
                        strictFirewall = it
                        prefs.edit().putBoolean("strict_firewall", it).apply()
                    },
                    onRefreshPrivacy = {
                        scope.launch {
                            privacyLoading = true
                            privacyApps = withContext(Dispatchers.IO) {
                                TakkitBackend.auditPrivacyApps(context)
                            }
                            privacyLoading = false
                        }
                    },
                    onOpenAppSettings = { pkg ->
                        val intent = Intent(
                            Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.parse("package:$pkg")
                        )
                        context.startActivity(intent)
                    }
                )

                TakkitNavTab.VPN -> VpnScreen(
                    regions = vpnRegions,
                    selectedRegion = selectedRegion,
                    onSelectRegion = { selectedRegion = it },
                    killSwitch = killSwitch,
                    onToggleKillSwitch = { killSwitch = it },
                    vpnConnected = vpnConnected,
                    vpnConnecting = vpnConnecting,
                    vpnIpText = vpnIpText,
                    statusMessage = vpnStatusMessage,
                    onToggleVpn = {
                        if (vpnConnected) {
                            scope.launch {
                                withContext(Dispatchers.IO) {
                                    vpnManager.disconnect()
                                }
                                vpnConnected = false
                                vpnIpText = "Adresse locale visible"
                                vpnStatusMessage = "VPN déconnecté."
                            }
                        } else {
                            val email = savedEmail
                            if (email.isNullOrBlank()) {
                                vpnStatusMessage = "Connectez votre compte Mensuel ou Annuel dans l'onglet Compte."
                                return@VpnScreen
                            }
                            scope.launch {
                                vpnConnecting = true
                                vpnStatusMessage = "Récupération de la configuration WireGuard..."
                                val cfgRes = withContext(Dispatchers.IO) {
                                    TakkitBackend.fetchVpnConfig(email, selectedRegion, killSwitch)
                                }
                                cfgRes.onSuccess { cfg ->
                                    val prepare = vpnManager.prepareVpn(context)
                                    if (prepare != null) {
                                        pendingWgConfig = cfg
                                        vpnPermissionLauncher.launch(prepare)
                                    } else {
                                        connectTunnelWithConfig(cfg)
                                    }
                                }.onFailure { err ->
                                    vpnConnecting = false
                                    vpnStatusMessage = err.message
                                }
                            }
                        }
                    }
                )

                TakkitNavTab.OUTILS -> OutilsScreen(
                    storageStats = storageStats,
                    signatureCount = signatureCount,
                    cloudSynced = cloudSynced,
                    message = toolsMessage,
                    onCleanCache = {
                        scope.launch {
                            toolsMessage = "Nettoyage en cours..."
                            val (count, freed) = withContext(Dispatchers.IO) { TakkitBackend.clearCache(context) }
                            storageStats = withContext(Dispatchers.IO) { TakkitBackend.getStorageStats(context) }
                            toolsMessage = if (count > 0) {
                                "$count fichier(s) temporaire(s) nettoyé(s) · $freed libérés"
                            } else {
                                "Stockage propre et mémoire optimisée (aucun fichier temporaire restant)."
                            }
                        }
                    },
                    onOpenSystemStorage = {
                        runCatching {
                            context.startActivity(Intent(Settings.ACTION_INTERNAL_STORAGE_SETTINGS))
                        }
                    },
                    onCheckUpdates = {
                        scope.launch {
                            toolsMessage = "Vérification en cours..."
                            val syncRes = withContext(Dispatchers.IO) {
                                TakkitBackend.syncWithCloud(
                                    context,
                                    savedEmail,
                                    scannedCount,
                                    alerts.size,
                                    strictFirewall,
                                    backgroundProtection
                                )
                            }
                            cloudSynced = syncRes.ok
                            if (syncRes.threatsCount > 0) signatureCount = syncRes.threatsCount
                            toolsMessage = if (syncRes.ok) {
                                "Base virus à jour ($signatureCount signatures) · Takkit v1.0.0"
                            } else {
                                "Impossible de joindre TonssProtect Cloud."
                            }
                        }
                    }
                )

                TakkitNavTab.COMPTE -> CompteScreen(
                    subscription = subscription,
                    deviceId = TakkitBackend.getDeviceId(context),
                    cloudSynced = cloudSynced,
                    onAuthSuccess = { sub ->
                        savedEmail = sub.email
                        subscription = sub
                        prefs.edit()
                            .putString("email", sub.email)
                            .putString("plan", sub.plan ?: "trial")
                            .putInt("days_remaining", sub.daysRemaining)
                            .apply()
                    },
                    onLogout = {
                        savedEmail = null
                        subscription = SubscriptionState(active = true, plan = "trial", daysRemaining = 7, email = null)
                        prefs.edit().remove("email").putString("plan", "trial").putInt("days_remaining", 7).apply()
                    }
                )
            }
        }
    }

    if (showAssistant) {
        AlertDialog(
            onDismissRequest = { showAssistant = false },
            containerColor = TakkitColors.CardElevated,
            title = {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Rounded.AutoAwesome, contentDescription = null, tint = TakkitColors.Cyan)
                    Text("Assistant Takkit", color = TakkitColors.TextPrimary, fontWeight = FontWeight.Bold)
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = if (alerts.isEmpty()) {
                            "Votre appareil est protégé. Le pare-feu strict et la détection locale sont actifs."
                        } else {
                            "${alerts.size} élément(s) nécessitent votre attention dans l'onglet Protections."
                        },
                        color = TakkitColors.TextSecondary,
                        fontSize = 13.sp
                    )
                    Text(
                        text = "Conseil : activez le VPN WireGuard avant de vous connecter à un Wi-Fi public.",
                        color = TakkitColors.Cyan,
                        fontSize = 12.sp
                    )
                }
            },
            confirmButton = {
                TextButton(onClick = { showAssistant = false }) {
                    Text("Compris", color = TakkitColors.AccentRedBright)
                }
            }
        )
    }
}

@Composable
private fun GlassCard(
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit
) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .background(TakkitColors.CardSurface)
            .border(1.dp, TakkitColors.BorderSubtle, RoundedCornerShape(18.dp))
            .padding(16.dp),
        content = content
    )
}

@Composable
private fun AccueilScreen(
    isProtected: Boolean,
    alertsCount: Int,
    subscription: SubscriptionState,
    isScanning: Boolean,
    scanProgress: Int,
    scanStatusLabel: String,
    lastScanLabel: String,
    scannedCount: Int,
    strictFirewall: Boolean,
    backgroundProtection: Boolean,
    scanFrequency: String,
    onOpenAssistant: () -> Unit,
    onStartQuickScan: () -> Unit,
    onToggleFirewall: (Boolean) -> Unit,
    onToggleBackground: (Boolean) -> Unit,
    onSelectFrequency: (String) -> Unit
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // Header avec logo Takkit, badges et bouton Assistant
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    TakkitAppLogo(modifier = Modifier.size(40.dp))
                    Column {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text(
                                text = "Takkit",
                                fontSize = 18.sp,
                                fontWeight = FontWeight.Bold,
                                color = TakkitColors.TextPrimary,
                                maxLines = 1
                            )
                            Text(
                                text = TakkitBackend.TAKKIT_VERSION,
                                fontSize = 11.sp,
                                color = TakkitColors.TextMuted,
                                maxLines = 1
                            )
                        }
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            modifier = Modifier.padding(top = 3.dp)
                        ) {
                            StatusPill(
                                text = if (isProtected) "Protégé" else "$alertsCount alerte(s)",
                                color = if (isProtected) TakkitColors.Emerald else TakkitColors.AccentRedBright
                            )
                            StatusPill(
                                text = subscription.badgeLabel(),
                                color = if (subscription.active) TakkitColors.Amber else TakkitColors.AccentRedBright
                            )
                        }
                    }
                }

                OutlinedButton(
                    onClick = onOpenAssistant,
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, TakkitColors.BorderSubtle),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                ) {
                    Icon(
                        imageVector = Icons.Rounded.AutoAwesome,
                        contentDescription = null,
                        tint = TakkitColors.Cyan,
                        modifier = Modifier.size(15.dp)
                    )
                    Spacer(Modifier.width(4.dp))
                    Text(
                        text = "Assistant",
                        color = TakkitColors.TextPrimary,
                        fontSize = 12.sp,
                        maxLines = 1,
                        softWrap = false
                    )
                }
            }
        }

        // Carte centrale d'analyse
        item {
            GlassCard {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    val ringColor = if (isProtected) TakkitColors.Emerald else TakkitColors.AccentRedBright
                    Box(
                        contentAlignment = Alignment.Center,
                        modifier = Modifier
                            .size(84.dp)
                            .clip(CircleShape)
                            .background(ringColor.copy(alpha = 0.14f))
                            .border(2.dp, ringColor.copy(alpha = 0.6f), CircleShape)
                    ) {
                        Icon(
                            imageVector = if (isProtected) Icons.Rounded.VerifiedUser else Icons.Rounded.GppBad,
                            contentDescription = null,
                            tint = ringColor,
                            modifier = Modifier.size(40.dp)
                        )
                    }

                    Spacer(Modifier.height(12.dp))

                    Text(
                        text = if (isProtected) "Votre appareil est protégé" else "Menace(s) détectée(s)",
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Bold,
                        color = TakkitColors.TextPrimary,
                        textAlign = TextAlign.Center
                    )

                    Spacer(Modifier.height(4.dp))

                    Text(
                        text = "Dernier scan : $lastScanLabel · Analysés : $scannedCount",
                        fontSize = 12.sp,
                        color = TakkitColors.TextSecondary,
                        textAlign = TextAlign.Center,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )

                    if (isScanning) {
                        Spacer(Modifier.height(12.dp))
                        LinearProgressIndicator(
                            progress = { (scanProgress / 100f).coerceIn(0f, 1f) },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(6.dp)
                                .clip(RoundedCornerShape(4.dp)),
                            color = TakkitColors.AccentRed,
                            trackColor = Color(0xFF232836)
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = "$scanProgress% · $scanStatusLabel",
                            fontSize = 11.sp,
                            color = TakkitColors.TextSecondary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    Spacer(Modifier.height(16.dp))

                    Button(
                        onClick = onStartQuickScan,
                        enabled = !isScanning,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = TakkitColors.AccentRed,
                            disabledContainerColor = TakkitColors.AccentRed.copy(alpha = 0.5f)
                        ),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                    ) {
                        Text(
                            text = if (isScanning) "Analyse en cours..." else "Lancer une analyse rapide",
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 14.sp,
                            color = Color.White,
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                }
            }
        }

        // Raccourcis interrupteurs & Fréquence d'analyse (Row équilibré sans débordement)
        item {
            GlassCard {
                ToggleSettingRow(
                    title = "Pare-feu strict & Anti-pistage",
                    subtitle = "Bloque les traceurs publicitaires et domaines malveillants",
                    checked = strictFirewall,
                    onCheckedChange = onToggleFirewall
                )

                HorizontalDivider(color = TakkitColors.BorderSubtle, modifier = Modifier.padding(vertical = 10.dp))

                ToggleSettingRow(
                    title = "Protection en arrière-plan",
                    subtitle = "Surveille les APK et fichiers téléchargés en continu",
                    checked = backgroundProtection,
                    onCheckedChange = onToggleBackground
                )

                HorizontalDivider(color = TakkitColors.BorderSubtle, modifier = Modifier.padding(vertical = 10.dp))

                Text(
                    text = "Analyse automatique : $scanFrequency",
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = TakkitColors.TextPrimary
                )
                Spacer(Modifier.height(8.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    listOf("Quotidien", "Hebdomadaire", "Manuel").forEach { option ->
                        val active = scanFrequency == option
                        OutlinedButton(
                            onClick = { onSelectFrequency(option) },
                            modifier = Modifier
                                .weight(1f)
                                .height(38.dp),
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(
                                1.dp,
                                if (active) TakkitColors.AccentRed else TakkitColors.BorderSubtle
                            ),
                            colors = ButtonDefaults.outlinedButtonColors(
                                containerColor = if (active) TakkitColors.AccentRed.copy(alpha = 0.18f) else Color.Transparent,
                                contentColor = if (active) Color.White else TakkitColors.TextSecondary
                            ),
                            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 0.dp)
                        ) {
                            Text(
                                text = option,
                                fontSize = 12.sp,
                                fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }
            }
        }

        // Autorisations système (Stockage complet & Batterie illimitée en arrière-plan)
        item {
            val ctx = LocalContext.current
            val hasAllFiles = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Environment.isExternalStorageManager()
            } else true
            val pm = ctx.getSystemService(Context.POWER_SERVICE) as? PowerManager
            val ignoringBattery = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                pm?.isIgnoringBatteryOptimizations(ctx.packageName) == true
            } else true

            GlassCard {
                Text(
                    text = "Autorisations système",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = TakkitColors.TextPrimary
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "Nécessaires pour scanner tous les dossiers et garder Takkit actif en arrière-plan.",
                    fontSize = 12.sp,
                    color = TakkitColors.TextSecondary
                )
                Spacer(Modifier.height(10.dp))

                SystemPermissionRow(
                    title = "Accès complet aux fichiers",
                    granted = hasAllFiles,
                    onRequest = {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                            val intent = Intent(
                                Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                                Uri.parse("package:${ctx.packageName}")
                            )
                            ctx.startActivity(intent)
                        }
                    }
                )

                HorizontalDivider(color = TakkitColors.BorderSubtle, modifier = Modifier.padding(vertical = 8.dp))

                SystemPermissionRow(
                    title = "Arrière-plan illimité (Batterie)",
                    granted = ignoringBattery,
                    onRequest = {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                            val intent = Intent(
                                Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                                Uri.parse("package:${ctx.packageName}")
                            )
                            ctx.startActivity(intent)
                        }
                    }
                )
            }
        }
    }
}

@Composable
private fun SystemPermissionRow(
    title: String,
    granted: Boolean,
    onRequest: () -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
            Text(
                text = title,
                fontSize = 13.sp,
                fontWeight = FontWeight.Medium,
                color = TakkitColors.TextPrimary
            )
            Text(
                text = if (granted) "Autorisé" else "Action requise",
                fontSize = 11.sp,
                color = if (granted) TakkitColors.Emerald else TakkitColors.Amber
            )
        }
        if (!granted) {
            OutlinedButton(
                onClick = onRequest,
                shape = RoundedCornerShape(8.dp),
                border = BorderStroke(1.dp, TakkitColors.AccentRed),
                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
            ) {
                Text(
                    text = "Autoriser",
                    fontSize = 11.sp,
                    color = TakkitColors.AccentRedBright,
                    maxLines = 1
                )
            }
        } else {
            StatusPill(text = "Actif", color = TakkitColors.Emerald)
        }
    }
}

@Composable
private fun ProtectionsScreen(
    subTab: ProtectionSubTab,
    onSelectSubTab: (ProtectionSubTab) -> Unit,
    isScanning: Boolean,
    alerts: List<ScanAlert>,
    quarantineItems: List<QuarantineEntry>,
    strictFirewall: Boolean,
    privacyApps: List<PrivacyAppAudit>,
    privacyLoading: Boolean,
    onQuickScan: () -> Unit,
    onFullScan: () -> Unit,
    onQuarantineAlert: (ScanAlert) -> Unit,
    onRestoreQuarantine: (QuarantineEntry) -> Unit,
    onDeleteQuarantine: (QuarantineEntry) -> Unit,
    onToggleFirewall: (Boolean) -> Unit,
    onRefreshPrivacy: () -> Unit,
    onOpenAppSettings: (String) -> Unit
) {
    var urlInput by remember { mutableStateOf("") }
    var urlResult by remember { mutableStateOf<Pair<Boolean, String>?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp, vertical = 14.dp)
    ) {
        Text(
            text = "Protections & Sécurité",
            fontSize = 20.sp,
            fontWeight = FontWeight.Bold,
            color = TakkitColors.TextPrimary
        )
        Spacer(Modifier.height(10.dp))

        // Sous-onglets équilibrés sur 1 ligne
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            ProtectionSubTab.entries.forEach { item ->
                val active = subTab == item
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(10.dp))
                        .background(if (active) TakkitColors.AccentRed else TakkitColors.CardSurface)
                        .border(1.dp, TakkitColors.BorderSubtle, RoundedCornerShape(10.dp))
                        .clickable { onSelectSubTab(item) }
                        .padding(vertical = 8.dp, horizontal = 4.dp)
                ) {
                    Text(
                        text = item.label,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = if (active) Color.White else TakkitColors.TextSecondary,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }

        Spacer(Modifier.height(14.dp))

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            when (subTab) {
                ProtectionSubTab.MENACES -> {
                    item {
                        GlassCard {
                            Text(
                                text = "Analyse des APK et fichiers",
                                fontWeight = FontWeight.Bold,
                                color = TakkitColors.TextPrimary,
                                fontSize = 15.sp
                            )
                            Spacer(Modifier.height(4.dp))
                            Text(
                                text = "Vérifie les applications installées, Téléchargements, Documents, WhatsApp et Telegram.",
                                color = TakkitColors.TextSecondary,
                                fontSize = 12.sp
                            )
                            Spacer(Modifier.height(12.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(
                                    onClick = onQuickScan,
                                    enabled = !isScanning,
                                    modifier = Modifier.weight(1f),
                                    colors = ButtonDefaults.buttonColors(containerColor = TakkitColors.AccentRed),
                                    shape = RoundedCornerShape(10.dp)
                                ) {
                                    Text("Scan rapide", fontSize = 12.sp, maxLines = 1, softWrap = false)
                                }
                                OutlinedButton(
                                    onClick = onFullScan,
                                    enabled = !isScanning,
                                    modifier = Modifier.weight(1f),
                                    border = BorderStroke(1.dp, TakkitColors.BorderSubtle),
                                    shape = RoundedCornerShape(10.dp)
                                ) {
                                    Text("Scan complet", fontSize = 12.sp, color = TakkitColors.TextPrimary, maxLines = 1, softWrap = false)
                                }
                            }
                        }
                    }

                    if (alerts.isEmpty()) {
                        item {
                            GlassCard {
                                Text(
                                    text = "Aucune menace détectée pour le moment.",
                                    color = TakkitColors.Emerald,
                                    fontWeight = FontWeight.SemiBold,
                                    fontSize = 13.sp
                                )
                            }
                        }
                    } else {
                        items(alerts, key = { it.id }) { alert ->
                            GlassCard {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(alert.title, color = TakkitColors.TextPrimary, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                                        Text(alert.detail, color = TakkitColors.TextSecondary, fontSize = 12.sp)
                                    }
                                    if (alert.path != null) {
                                        Spacer(Modifier.width(8.dp))
                                        Button(
                                            onClick = { onQuarantineAlert(alert) },
                                            colors = ButtonDefaults.buttonColors(containerColor = TakkitColors.AccentRed),
                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                                            shape = RoundedCornerShape(8.dp)
                                        ) {
                                            Text("Isoler", fontSize = 12.sp, maxLines = 1)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                ProtectionSubTab.QUARANTAINE -> {
                    if (quarantineItems.isEmpty()) {
                        item {
                            GlassCard {
                                Text(
                                    text = "Quarantaine vide",
                                    fontWeight = FontWeight.Bold,
                                    color = TakkitColors.TextPrimary,
                                    fontSize = 14.sp
                                )
                                Text(
                                    text = "Les fichiers suspects isolés apparaîtront ici.",
                                    color = TakkitColors.TextSecondary,
                                    fontSize = 12.sp
                                )
                            }
                        }
                    } else {
                        items(quarantineItems, key = { it.quarantinePath }) { item ->
                            GlassCard {
                                Text(item.fileName, fontWeight = FontWeight.Bold, color = TakkitColors.TextPrimary, fontSize = 14.sp)
                                Text("${item.sizeHuman} · ${item.originalPath}", color = TakkitColors.TextSecondary, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Spacer(Modifier.height(10.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    OutlinedButton(
                                        onClick = { onRestoreQuarantine(item) },
                                        modifier = Modifier.weight(1f),
                                        border = BorderStroke(1.dp, TakkitColors.BorderSubtle)
                                    ) {
                                        Text("Restaurer", fontSize = 12.sp, color = TakkitColors.TextPrimary, maxLines = 1)
                                    }
                                    Button(
                                        onClick = { onDeleteQuarantine(item) },
                                        modifier = Modifier.weight(1f),
                                        colors = ButtonDefaults.buttonColors(containerColor = TakkitColors.AccentRed)
                                    ) {
                                        Text("Supprimer", fontSize = 12.sp, maxLines = 1)
                                    }
                                }
                            }
                        }
                    }
                }

                ProtectionSubTab.PARE_FEU -> {
                    item {
                        GlassCard {
                            ToggleSettingRow(
                                title = "Pare-feu strict & Anti-pistage",
                                subtitle = "Bloque les traceurs publicitaires et domaines malveillants",
                                checked = strictFirewall,
                                onCheckedChange = onToggleFirewall
                            )
                            Spacer(Modifier.height(12.dp))
                            Text(
                                text = "Vérificateur de lien suspect",
                                fontWeight = FontWeight.SemiBold,
                                color = TakkitColors.TextPrimary,
                                fontSize = 13.sp
                            )
                            Spacer(Modifier.height(6.dp))
                            OutlinedTextField(
                                value = urlInput,
                                onValueChange = { urlInput = it },
                                placeholder = { Text("https://exemple.com", fontSize = 13.sp) },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            Spacer(Modifier.height(8.dp))
                            Button(
                                onClick = { urlResult = TakkitBackend.checkLinkSafety(urlInput) },
                                colors = ButtonDefaults.buttonColors(containerColor = TakkitColors.AccentRed),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text("Analyser le lien", fontSize = 13.sp)
                            }
                            urlResult?.let { (safe, msg) ->
                                Spacer(Modifier.height(8.dp))
                                Text(
                                    text = msg,
                                    color = if (safe) TakkitColors.Emerald else TakkitColors.AccentRedBright,
                                    fontSize = 12.sp
                                )
                            }
                        }
                    }
                }

                ProtectionSubTab.CONFIDENTIALITE -> {
                    item {
                        GlassCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text("Audit des permissions sensibles", fontWeight = FontWeight.Bold, color = TakkitColors.TextPrimary, fontSize = 14.sp)
                                    Text("Caméra, Micro, Localisation, Contacts, SMS", color = TakkitColors.TextSecondary, fontSize = 12.sp)
                                }
                                IconButton(onClick = onRefreshPrivacy) {
                                    Icon(Icons.Rounded.Refresh, contentDescription = "Actualiser", tint = TakkitColors.Cyan)
                                }
                            }
                        }
                    }
                    if (privacyLoading) {
                        item {
                            Box(modifier = Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) {
                                CircularProgressIndicator(color = TakkitColors.AccentRed)
                            }
                        }
                    } else {
                        items(privacyApps, key = { it.packageName }) { app ->
                            GlassCard {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(app.appName, fontWeight = FontWeight.Bold, color = TakkitColors.TextPrimary, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        Text(
                                            text = app.permissions.joinToString(" · "),
                                            color = TakkitColors.Amber,
                                            fontSize = 12.sp
                                        )
                                    }
                                    TextButton(onClick = { onOpenAppSettings(app.packageName) }) {
                                        Text("Gérer", color = TakkitColors.Cyan, fontSize = 12.sp)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun VpnScreen(
    regions: List<String>,
    selectedRegion: String,
    onSelectRegion: (String) -> Unit,
    killSwitch: Boolean,
    onToggleKillSwitch: (Boolean) -> Unit,
    vpnConnected: Boolean,
    vpnConnecting: Boolean,
    vpnIpText: String,
    statusMessage: String?,
    onToggleVpn: () -> Unit
) {
    var menuExpanded by remember { mutableStateOf(false) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "VPN sécurisé Takkit",
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Bold,
                    color = TakkitColors.TextPrimary
                )
                StatusPill(
                    text = if (vpnConnected) "Connecté" else "Déconnecté",
                    color = if (vpnConnected) TakkitColors.Emerald else TakkitColors.TextSecondary
                )
            }
            Text(
                text = "Tunnel WireGuard natif chiffré pour protéger votre trafic sur tous les réseaux Wi-Fi et mobiles.",
                color = TakkitColors.TextSecondary,
                fontSize = 12.sp,
                modifier = Modifier.padding(top = 4.dp)
            )
        }

        item {
            GlassCard {
                Text(
                    text = "SERVEUR DE SORTIE",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = TakkitColors.TextMuted
                )
                Spacer(Modifier.height(8.dp))
                Box(modifier = Modifier.fillMaxWidth()) {
                    OutlinedButton(
                        onClick = { menuExpanded = true },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, TakkitColors.BorderSubtle)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(selectedRegion, color = TakkitColors.TextPrimary, fontSize = 14.sp)
                            Icon(Icons.Rounded.ArrowDropDown, contentDescription = null, tint = TakkitColors.TextSecondary)
                        }
                    }
                    DropdownMenu(
                        expanded = menuExpanded,
                        onDismissRequest = { menuExpanded = false },
                        modifier = Modifier.background(TakkitColors.CardElevated)
                    ) {
                        regions.forEach { region ->
                            DropdownMenuItem(
                                text = { Text(region, color = TakkitColors.TextPrimary) },
                                onClick = {
                                    onSelectRegion(region)
                                    menuExpanded = false
                                }
                            )
                        }
                    }
                }

                HorizontalDivider(color = TakkitColors.BorderSubtle, modifier = Modifier.padding(vertical = 12.dp))

                ToggleSettingRow(
                    title = "Kill Switch automatique",
                    subtitle = "Coupe le trafic si le tunnel sécurisé s'interrompt",
                    checked = killSwitch,
                    onCheckedChange = onToggleKillSwitch
                )
            }
        }

        item {
            GlassCard {
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    val btnColor = if (vpnConnected) TakkitColors.AccentRed else TakkitColors.Emerald
                    Box(
                        contentAlignment = Alignment.Center,
                        modifier = Modifier
                            .size(144.dp)
                            .clip(CircleShape)
                            .background(btnColor.copy(alpha = 0.14f))
                            .border(2.dp, btnColor, CircleShape)
                            .clickable(enabled = !vpnConnecting) { onToggleVpn() }
                    ) {
                        if (vpnConnecting) {
                            CircularProgressIndicator(color = btnColor)
                        } else {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Icon(
                                    imageVector = Icons.Rounded.PowerSettingsNew,
                                    contentDescription = null,
                                    tint = btnColor,
                                    modifier = Modifier.size(34.dp)
                                )
                                Spacer(Modifier.height(6.dp))
                                Text(
                                    text = if (vpnConnected) "Déconnecter" else "Connecter",
                                    color = TakkitColors.TextPrimary,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 14.sp
                                )
                            }
                        }
                    }

                    Spacer(Modifier.height(14.dp))
                    Text(
                        text = "Adresse réseau : $vpnIpText",
                        color = if (vpnConnected) TakkitColors.Emerald else TakkitColors.TextSecondary,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium
                    )
                    statusMessage?.let {
                        Spacer(Modifier.height(6.dp))
                        Text(
                            text = it,
                            color = TakkitColors.TextSecondary,
                            fontSize = 12.sp,
                            textAlign = TextAlign.Center
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun OutilsScreen(
    storageStats: StorageStats,
    signatureCount: Int,
    cloudSynced: Boolean,
    message: String?,
    onCleanCache: () -> Unit,
    onOpenSystemStorage: () -> Unit,
    onCheckUpdates: () -> Unit
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Text(
                text = "Outils & Entretien",
                fontSize = 20.sp,
                fontWeight = FontWeight.Bold,
                color = TakkitColors.TextPrimary
            )
        }

        item {
            GlassCard {
                Text("Stockage & Mémoire", fontWeight = FontWeight.Bold, color = TakkitColors.TextPrimary, fontSize = 15.sp)
                Spacer(Modifier.height(8.dp))
                LinearProgressIndicator(
                    progress = { storageStats.usedFraction },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(8.dp)
                        .clip(RoundedCornerShape(4.dp)),
                    color = TakkitColors.AccentRed,
                    trackColor = Color(0xFF232836)
                )
                Spacer(Modifier.height(8.dp))
                Text(
                    text = "Libre : ${storageStats.freeHuman} / ${storageStats.totalHuman} · RAM libre : ${storageStats.ramFreeHuman}",
                    color = TakkitColors.TextSecondary,
                    fontSize = 12.sp
                )
                Text(
                    text = "Fichiers temporaires & miniatures : ${storageStats.cacheHuman} (${storageStats.cleanableCount} élément(s))",
                    color = TakkitColors.TextMuted,
                    fontSize = 12.sp,
                    modifier = Modifier.padding(top = 2.dp)
                )
                Spacer(Modifier.height(12.dp))
                Button(
                    onClick = onCleanCache,
                    colors = ButtonDefaults.buttonColors(containerColor = TakkitColors.AccentRed),
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Text("Nettoyer le cache et fichiers temporaires", fontSize = 13.sp, maxLines = 1)
                }
                Spacer(Modifier.height(8.dp))
                OutlinedButton(
                    onClick = onOpenSystemStorage,
                    border = BorderStroke(1.dp, TakkitColors.BorderSubtle),
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Text("Gérer le stockage système Android", color = TakkitColors.TextPrimary, fontSize = 12.sp, maxLines = 1)
                }
            }
        }

        item {
            GlassCard {
                Text("Base virus & Mises à jour", fontWeight = FontWeight.Bold, color = TakkitColors.TextPrimary, fontSize = 15.sp)
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "Signatures actives : $signatureCount · Cloud : ${if (cloudSynced) "Connecté" else "Local"}",
                    color = TakkitColors.TextSecondary,
                    fontSize = 12.sp
                )
                Spacer(Modifier.height(12.dp))
                OutlinedButton(
                    onClick = onCheckUpdates,
                    border = BorderStroke(1.dp, TakkitColors.BorderSubtle),
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Text("Vérifier les mises à jour", color = TakkitColors.TextPrimary, fontSize = 13.sp)
                }
                message?.let {
                    Spacer(Modifier.height(8.dp))
                    Text(it, color = TakkitColors.Emerald, fontSize = 12.sp)
                }
            }
        }
    }
}

@Composable
private fun CompteScreen(
    subscription: SubscriptionState,
    deviceId: String,
    cloudSynced: Boolean,
    onAuthSuccess: (SubscriptionState) -> Unit,
    onLogout: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var emailInput by remember { mutableStateOf("") }
    var passwordInput by remember { mutableStateOf("") }
    var authBusy by remember { mutableStateOf(false) }
    var authError by remember { mutableStateOf<String?>(null) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Text(
                text = "Compte & Abonnement",
                fontSize = 20.sp,
                fontWeight = FontWeight.Bold,
                color = TakkitColors.TextPrimary
            )
        }

        item {
            GlassCard {
                Text("Abonnement actuel", fontWeight = FontWeight.Bold, color = TakkitColors.TextPrimary, fontSize = 15.sp)
                Spacer(Modifier.height(6.dp))
                StatusPill(
                    text = subscription.badgeLabel(),
                    color = if (subscription.active) TakkitColors.Emerald else TakkitColors.AccentRedBright
                )
                Spacer(Modifier.height(8.dp))
                Text(
                    text = "E-mail : ${subscription.email ?: "Non connecté (essai local)"}",
                    color = TakkitColors.TextSecondary,
                    fontSize = 12.sp
                )
                Text(
                    text = "Appareil : $deviceId · TonssBase : ${if (cloudSynced) "Synchronisé" else "En attente"}",
                    color = TakkitColors.TextMuted,
                    fontSize = 11.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }

        item {
            GlassCard {
                if (subscription.email != null) {
                    Button(
                        onClick = onLogout,
                        colors = ButtonDefaults.buttonColors(containerColor = TakkitColors.AccentRed),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Se déconnecter")
                    }
                } else {
                    Text("Connexion TonssBase Auth", fontWeight = FontWeight.Bold, color = TakkitColors.TextPrimary, fontSize = 15.sp)
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(
                        value = emailInput,
                        onValueChange = { emailInput = it },
                        label = { Text("E-mail") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(
                        value = passwordInput,
                        onValueChange = { passwordInput = it },
                        label = { Text("Mot de passe") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier.fillMaxWidth()
                    )
                    authError?.let {
                        Spacer(Modifier.height(6.dp))
                        Text(it, color = TakkitColors.AccentRedBright, fontSize = 12.sp)
                    }
                    Spacer(Modifier.height(12.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = {
                                scope.launch {
                                    authBusy = true
                                    authError = null
                                    val res = withContext(Dispatchers.IO) {
                                        TakkitBackend.loginOrRegister(context, emailInput, passwordInput, "login")
                                    }
                                    authBusy = false
                                    res.onSuccess { onAuthSuccess(it) }
                                        .onFailure { authError = it.message }
                                }
                            },
                            enabled = !authBusy,
                            modifier = Modifier.weight(1f),
                            colors = ButtonDefaults.buttonColors(containerColor = TakkitColors.AccentRed)
                        ) {
                            Text("Connexion", maxLines = 1)
                        }
                        OutlinedButton(
                            onClick = {
                                scope.launch {
                                    authBusy = true
                                    authError = null
                                    val res = withContext(Dispatchers.IO) {
                                        TakkitBackend.loginOrRegister(context, emailInput, passwordInput, "register")
                                    }
                                    authBusy = false
                                    res.onSuccess { onAuthSuccess(it) }
                                        .onFailure { authError = it.message }
                                }
                            },
                            enabled = !authBusy,
                            modifier = Modifier.weight(1f),
                            border = BorderStroke(1.dp, TakkitColors.BorderSubtle)
                        ) {
                            Text("Créer compte", color = TakkitColors.TextPrimary, maxLines = 1)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun TakkitAppLogo(modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val logoBitmap: ImageBitmap? = remember(context) {
        runCatching {
            val drawable = context.packageManager.getApplicationIcon(context.packageName)
            val w = drawable.intrinsicWidth.coerceAtLeast(96)
            val h = drawable.intrinsicHeight.coerceAtLeast(96)
            val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
            val canvas = AndroidCanvas(bmp)
            drawable.setBounds(0, 0, w, h)
            drawable.draw(canvas)
            bmp.asImageBitmap()
        }.getOrNull()
    }

    if (logoBitmap != null) {
        Image(
            bitmap = logoBitmap,
            contentDescription = "Logo Takkit",
            modifier = modifier.clip(RoundedCornerShape(10.dp))
        )
    } else {
        Box(
            contentAlignment = Alignment.Center,
            modifier = modifier
                .clip(RoundedCornerShape(10.dp))
                .background(TakkitColors.AccentRed)
        ) {
            Text(
                text = "T",
                color = Color.White,
                fontWeight = FontWeight.ExtraBold,
                fontSize = 20.sp
            )
        }
    }
}

@Composable
private fun StatusPill(text: String, color: Color) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(50))
            .background(color.copy(alpha = 0.14f))
            .border(1.dp, color.copy(alpha = 0.4f), RoundedCornerShape(50))
            .padding(horizontal = 8.dp, vertical = 3.dp)
    ) {
        Text(
            text = text,
            color = color,
            fontSize = 10.sp,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
            softWrap = false,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
private fun ToggleSettingRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f).padding(end = 10.dp)) {
            Text(
                text = title,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold,
                color = TakkitColors.TextPrimary
            )
            Text(
                text = subtitle,
                fontSize = 12.sp,
                color = TakkitColors.TextSecondary
            )
        }
        Switch(
            checked = checked,
            onCheckedChange = onCheckedChange,
            colors = SwitchDefaults.colors(
                checkedThumbColor = Color.White,
                checkedTrackColor = TakkitColors.AccentRed,
                uncheckedThumbColor = TakkitColors.TextSecondary,
                uncheckedTrackColor = Color(0xFF232836)
            )
        )
    }
}
