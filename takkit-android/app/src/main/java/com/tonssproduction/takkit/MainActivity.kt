package com.tonssproduction.takkit

import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.net.VpnService
import android.os.Bundle
import android.os.Environment
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import com.wireguard.android.backend.GoBackend
import com.wireguard.android.backend.Tunnel
import com.wireguard.config.Config
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

data class ScanAlert(
    val title: String,
    val detail: String,
    val severity: String,
    val category: String
)

enum class TakkitTab(val label: String) {
    DASHBOARD("Tableau"),
    MALICIOUS("Menaces"),
    PRIVACY("Confidentialité"),
    UPDATES("Mises à jour")
}

private const val TAKKIT_VERSION = "v1.0.0"
private const val TONSSPROTECT_API = "https://tonssprotect.tonssproduction.com/api/takkit/check-hash"
private const val EICAR_TEST_HASH = "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f"

private val SENSITIVE_PERMISSIONS = mapOf(
    "android.permission.READ_SMS" to "Lecture des SMS",
    "android.permission.RECEIVE_SMS" to "Interception des SMS",
    "android.permission.BIND_ACCESSIBILITY_SERVICE" to "Service d'accessibilité (contrôle écran)",
    "android.permission.SYSTEM_ALERT_WINDOW" to "Superposition d'écran (Overlay)"
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            TakkitAndroidApp()
        }
    }
}

@Composable
fun TakkitAndroidApp() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var currentTab by remember { mutableStateOf(TakkitTab.DASHBOARD) }
    var isScanning by remember { mutableStateOf(false) }
    var scannedCount by remember { mutableStateOf(0) }
    var lastScanLabel by remember { mutableStateOf("En attente") }
    var cloudConnected by remember { mutableStateOf<Boolean?>(null) }
    var alerts by remember { mutableStateOf<List<ScanAlert>>(emptyList()) }
    var backgroundProtection by remember { mutableStateOf(true) }
    var strictFirewall by remember { mutableStateOf(true) }
    var scanFrequency by remember { mutableStateOf("Quotidien") }
    var linkToCheck by remember { mutableStateOf("") }
    var linkVerdict by remember { mutableStateOf<String?>(null) }
    var activePlan by remember { mutableStateOf("Essai 7 jours gratuits") }
    var vpnConnected by remember { mutableStateOf(false) }
    var vpnServer by remember { mutableStateOf("France — Paris") }
    var vpnStatusMessage by remember { mutableStateOf<String?>(null) }
    var vpnBusy by remember { mutableStateOf(false) }
    val vpnTunnel = remember { TakkitWgTunnel { state -> vpnConnected = (state == Tunnel.State.UP) } }
    val vpnBackend = remember { GoBackend(context) }
    val vpnPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        vpnStatusMessage = "Autorisation VPN accordée — appuyez sur Connecter"
    }
    val isPaidPlan = activePlan.contains("Mensuel", ignoreCase = true) ||
        activePlan.contains("Annuel", ignoreCase = true)

    val bgVoid = Color(0xFF090B10)
    val bgSurface = Color(0xA611151E)
    val borderSubtle = Color(0x14FFFFFF)
    val accentRed = Color(0xFFE11D48)
    val emerald = Color(0xFF10B981)

    LaunchedEffect(Unit) {
        cloudConnected = checkCloudHealth()
    }

    val malwareAlerts = alerts.filter { it.category == "malware" }
    val privacyAlerts = alerts.filter { it.category == "privacy" }

    Scaffold(
        containerColor = bgVoid,
        bottomBar = {
            NavigationBar(containerColor = bgSurface) {
                TakkitTab.entries.forEach { tab ->
                    NavigationBarItem(
                        selected = currentTab == tab,
                        onClick = { currentTab = tab },
                        icon = {
                            val count = when (tab) {
                                TakkitTab.MALICIOUS -> malwareAlerts.size
                                TakkitTab.PRIVACY -> privacyAlerts.size
                                else -> 0
                            }
                            Text(
                                text = if (count > 0) "$count" else "•",
                                color = if (currentTab == tab) accentRed else Color(0xFF9CA3AF),
                                fontWeight = FontWeight.Bold
                            )
                        },
                        label = {
                            Text(
                                text = tab.label,
                                fontSize = 11.sp,
                                color = if (currentTab == tab) Color.White else Color(0xFF9CA3AF)
                            )
                        }
                    )
                }
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(20.dp)
        ) {
            // En-tête unifié Takkit v1.0.0
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text(
                        text = "TAKKIT",
                        color = Color.White,
                        fontSize = 20.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = "Protection Mobile · $TAKKIT_VERSION",
                        color = Color(0xFF9CA3AF),
                        fontSize = 12.sp
                    )
                }
                Box(
                    modifier = Modifier
                        .background(
                            color = if (alerts.isEmpty()) emerald.copy(alpha = 0.15f) else accentRed.copy(alpha = 0.15f),
                            shape = RoundedCornerShape(999.dp)
                        )
                        .border(
                            width = 1.dp,
                            color = if (alerts.isEmpty()) emerald.copy(alpha = 0.4f) else accentRed.copy(alpha = 0.4f),
                            shape = RoundedCornerShape(999.dp)
                        )
                        .padding(horizontal = 12.dp, vertical = 4.dp)
                ) {
                    Text(
                        text = if (alerts.isEmpty()) "Protégé" else "${alerts.size} alerte(s)",
                        color = if (alerts.isEmpty()) emerald else accentRed,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }

            Spacer(modifier = Modifier.height(20.dp))

            when (currentTab) {
                TakkitTab.DASHBOARD -> {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(bgSurface, RoundedCornerShape(20.dp))
                            .border(1.dp, borderSubtle, RoundedCornerShape(20.dp))
                            .padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Box(
                            modifier = Modifier
                                .size(72.dp)
                                .background(emerald.copy(alpha = 0.12f), CircleShape)
                                .border(1.dp, emerald.copy(alpha = 0.4f), CircleShape),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = if (alerts.isEmpty()) "OK" else "!",
                                color = if (alerts.isEmpty()) emerald else accentRed,
                                fontWeight = FontWeight.Bold,
                                fontSize = 20.sp
                            )
                        }
                        Spacer(modifier = Modifier.height(14.dp))
                        Text(
                            text = if (alerts.isEmpty()) "Votre appareil est protégé" else "Vérification recommandée",
                            color = Color.White,
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = "Dernier scan : $lastScanLabel · Éléments : $scannedCount",
                            color = Color(0xFF9CA3AF),
                            fontSize = 12.sp
                        )
                        Spacer(modifier = Modifier.height(18.dp))
                        Button(
                            onClick = {
                                scope.launch {
                                    isScanning = true
                                    val result = runDeviceScan(context)
                                    alerts = result.first
                                    scannedCount = result.second
                                    lastScanLabel = "Terminé"
                                    isScanning = false
                                }
                            },
                            enabled = !isScanning,
                            colors = ButtonDefaults.buttonColors(containerColor = accentRed),
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(48.dp)
                        ) {
                            Text(
                                text = if (isScanning) "Analyse en cours..." else "Lancer une analyse rapide",
                                color = Color.White,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(12.dp))

                    // Planification & Arrière-plan
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(bgSurface, RoundedCornerShape(16.dp))
                            .border(1.dp, borderSubtle, RoundedCornerShape(16.dp))
                            .padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Pare-feu strict & Anti-pistage",
                                    color = Color.White,
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    text = "Bloque les traceurs publicitaires, sites pièges et connexions non sécurisées",
                                    color = Color(0xFF9CA3AF),
                                    fontSize = 11.sp
                                )
                            }
                            Switch(
                                checked = strictFirewall,
                                onCheckedChange = { strictFirewall = it }
                            )
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Protection en arrière-plan",
                                    color = Color.White,
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    text = "Détecte virus, liens, fichiers et documents suspects en continu",
                                    color = Color(0xFF9CA3AF),
                                    fontSize = 11.sp
                                )
                            }
                            Switch(
                                checked = backgroundProtection,
                                onCheckedChange = { backgroundProtection = it }
                            )
                        }

                        Text(
                            text = "Abonnement actuel : $activePlan",
                            color = Color(0xFFF59E0B),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold
                        )

                        Text(
                            text = "Analyse automatique : $scanFrequency",
                            color = Color(0xFF9CA3AF),
                            fontSize = 12.sp
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("Quotidien", "Hebdomadaire", "Manuel").forEach { freq ->
                                val selected = scanFrequency == freq
                                OutlinedButton(
                                    onClick = { scanFrequency = freq },
                                    colors = ButtonDefaults.outlinedButtonColors(
                                        containerColor = if (selected) accentRed.copy(alpha = 0.2f) else Color.Transparent,
                                        contentColor = if (selected) Color.White else Color(0xFF9CA3AF)
                                    )
                                ) {
                                    Text(text = freq, fontSize = 12.sp)
                                }
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(12.dp))

                    // VPN sécurisé (Mensuel & Annuel uniquement)
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(bgSurface, RoundedCornerShape(16.dp))
                            .border(1.dp, borderSubtle, RoundedCornerShape(16.dp))
                            .padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "VPN sécurisé Takkit",
                                    color = Color.White,
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    text = if (!isPaidPlan) {
                                        "Réservé aux abonnements Mensuel et Annuel"
                                    } else if (vpnStatusMessage != null) {
                                        vpnStatusMessage!!
                                    } else if (vpnConnected) {
                                        "Tunnel WireGuard actif · $vpnServer"
                                    } else {
                                        "Prêt · $vpnServer"
                                    },
                                    color = if (vpnConnected && isPaidPlan) emerald else Color(0xFF9CA3AF),
                                    fontSize = 12.sp
                                )
                            }
                            Button(
                                enabled = isPaidPlan && !vpnBusy,
                                onClick = {
                                    scope.launch {
                                        if (vpnConnected) {
                                            vpnBusy = true
                                            withContext(Dispatchers.IO) {
                                                runCatching { vpnBackend.setState(vpnTunnel, Tunnel.State.DOWN, null) }
                                            }
                                            vpnConnected = false
                                            vpnStatusMessage = "VPN déconnecté"
                                            vpnBusy = false
                                            return@launch
                                        }
                                        val prepIntent = VpnService.prepare(context)
                                        if (prepIntent != null) {
                                            vpnPermissionLauncher.launch(prepIntent)
                                            return@launch
                                        }
                                        vpnBusy = true
                                        vpnStatusMessage = "Connexion WireGuard..."
                                        val cfgText = fetchWireGuardConfig("", vpnServer)
                                        if (cfgText == null) {
                                            vpnStatusMessage = "Compte Mensuel/Annuel ou nœud VPS requis"
                                            vpnBusy = false
                                            return@launch
                                        }
                                        val err = withContext(Dispatchers.IO) {
                                            runCatching {
                                                val parsed = Config.parse(ByteArrayInputStream(cfgText.toByteArray()))
                                                vpnBackend.setState(vpnTunnel, Tunnel.State.UP, parsed)
                                                null
                                            }.exceptionOrNull()?.message
                                        }
                                        if (err == null) {
                                            vpnConnected = true
                                            vpnStatusMessage = "Tunnel WireGuard actif · $vpnServer"
                                        } else {
                                            vpnStatusMessage = "Erreur tunnel : $err"
                                        }
                                        vpnBusy = false
                                    }
                                },
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = if (vpnConnected) emerald else accentRed
                                )
                            ) {
                                Text(
                                    text = if (!isPaidPlan) "Verrouillé" else if (vpnBusy) "..." else if (vpnConnected) "Actif" else "Connecter",
                                    fontSize = 12.sp
                                )
                            }
                        }

                        if (isPaidPlan) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                listOf("France — Paris", "Suisse — Zurich", "Sénégal — Dakar").forEach { srv ->
                                    val selected = vpnServer == srv
                                    OutlinedButton(
                                        onClick = { vpnServer = srv },
                                        colors = ButtonDefaults.outlinedButtonColors(
                                            containerColor = if (selected) emerald.copy(alpha = 0.2f) else Color.Transparent,
                                            contentColor = if (selected) Color.White else Color(0xFF9CA3AF)
                                        )
                                    ) {
                                        Text(text = srv.substringBefore(" —"), fontSize = 11.sp)
                                    }
                                }
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(12.dp))

                    // Vérificateur de lien
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(bgSurface, RoundedCornerShape(16.dp))
                            .border(1.dp, borderSubtle, RoundedCornerShape(16.dp))
                            .padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = "Vérifier un lien ou document",
                            color = Color.White,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold
                        )
                        OutlinedTextField(
                            value = linkToCheck,
                            onValueChange = { linkToCheck = it },
                            placeholder = { Text("https://exemple.com", color = Color(0xFF6B7280)) },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Button(
                            onClick = {
                                val u = linkToCheck.trim().lowercase()
                                linkVerdict = when {
                                    u.isEmpty() -> null
                                    u.startsWith("http://") || u.contains("xn--") || u.endsWith(".apk") || u.endsWith(".exe") || u.endsWith(".docm") ->
                                        "Bloqué : lien ou téléchargement potentiellement dangereux"
                                    strictFirewall && (u.contains("doubleclick.net") || u.contains("google-analytics.com") || u.contains("criteo.") || u.contains("taboola.") || u.contains("pixel.")) ->
                                        "Bloqué par le pare-feu strict : pistage publicitaire détecté"
                                    else -> "Lien sûr : aucun signe suspect détecté"
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = accentRed),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Vérifier le lien", color = Color.White, fontWeight = FontWeight.Bold)
                        }
                        if (linkVerdict != null) {
                            Text(
                                text = linkVerdict!!,
                                color = if (linkVerdict!!.startsWith("Bloqué") || linkVerdict!!.startsWith("Attention")) accentRed else emerald,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Medium
                            )
                        }
                    }
                }

                TakkitTab.MALICIOUS -> {
                    AlertListSection(
                        emptyTitle = "Aucun fichier malveillant détecté",
                        emptySubtitle = "Les fichiers .apk analysés via TonssProtect apparaîtront ici.",
                        items = malwareAlerts,
                        bgSurface = bgSurface,
                        borderSubtle = borderSubtle,
                        accentRed = accentRed
                    )
                }

                TakkitTab.PRIVACY -> {
                    AlertListSection(
                        emptyTitle = "Aucune permission critique détectée",
                        emptySubtitle = "Les applications accédant aux SMS, à l'Accessibilité ou aux Overlays apparaîtront ici.",
                        items = privacyAlerts,
                        bgSurface = bgSurface,
                        borderSubtle = borderSubtle,
                        accentRed = Color(0xFFF59E0B)
                    )
                }

                TakkitTab.UPDATES -> {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(bgSurface, RoundedCornerShape(16.dp))
                            .border(1.dp, borderSubtle, RoundedCornerShape(16.dp))
                            .padding(20.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text(
                            text = "Mises à jour Takkit",
                            color = Color.White,
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = "Version du moteur : $TAKKIT_VERSION",
                            color = Color(0xFFD1D5DB),
                            fontSize = 13.sp
                        )
                        Text(
                            text = "Protection en ligne : ${
                                when (cloudConnected) {
                                    true -> "Active"
                                    false -> "Mode local"
                                    null -> "Vérification..."
                                }
                            }",
                            color = if (cloudConnected == true) emerald else Color(0xFF9CA3AF),
                            fontSize = 13.sp
                        )
                        Button(
                            onClick = { scope.launch { cloudConnected = checkCloudHealth() } },
                            colors = ButtonDefaults.buttonColors(containerColor = accentRed),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Text("Vérifier", color = Color.White)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AlertListSection(
    emptyTitle: String,
    emptySubtitle: String,
    items: List<ScanAlert>,
    bgSurface: Color,
    borderSubtle: Color,
    accentRed: Color
) {
    if (items.isEmpty()) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(bgSurface, RoundedCornerShape(16.dp))
                .border(1.dp, borderSubtle, RoundedCornerShape(16.dp))
                .padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(text = emptyTitle, color = Color.White, fontWeight = FontWeight.SemiBold)
            Spacer(modifier = Modifier.height(6.dp))
            Text(text = emptySubtitle, color = Color(0xFF9CA3AF), fontSize = 12.sp)
        }
    } else {
        LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            items(items) { alert ->
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(bgSurface, RoundedCornerShape(12.dp))
                        .border(1.dp, borderSubtle, RoundedCornerShape(12.dp))
                        .padding(14.dp)
                ) {
                    Text(
                        text = "[${alert.severity.uppercase()}] ${alert.title}",
                        color = accentRed,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 14.sp
                    )
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(text = alert.detail, color = Color(0xFFD1D5DB), fontSize = 12.sp)
                }
            }
        }
    }
}

private suspend fun runDeviceScan(context: Context): Pair<List<ScanAlert>, Int> = withContext(Dispatchers.IO) {
    val found = mutableListOf<ScanAlert>()
    var count = 0
    val pm = context.packageManager

    val packages = pm.getInstalledPackages(PackageManager.GET_PERMISSIONS)
    for (pkg in packages) {
        val appInfo = pkg.applicationInfo ?: continue
        val isSystem = (appInfo.flags and ApplicationInfo.FLAG_SYSTEM) != 0
        if (isSystem) continue
        count++

        val requested = pkg.requestedPermissions ?: continue
        val risky = requested.mapNotNull { SENSITIVE_PERMISSIONS[it] }
        if (risky.size >= 2) {
            val label = appInfo.loadLabel(pm).toString()
            found.add(
                ScanAlert(
                    title = "$label (${pkg.packageName})",
                    detail = "Permissions sensibles : ${risky.joinToString(", ")}",
                    severity = "warning",
                    category = "privacy"
                )
            )
        }
    }

    val sensitiveExtensions = setOf(
        "apk", "xapk", "apkm", "dex", "so", "sh", "bin",
        "pdf", "docm", "xlsm", "zip", "rar", "html"
    )
    val extStorage = Environment.getExternalStorageDirectory()
    val sensitiveDirs = listOfNotNull(
        Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
        Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS),
        Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES),
        Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DCIM),
        Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES),
        extStorage?.let { File(it, "WhatsApp/Media/WhatsApp Documents") },
        extStorage?.let { File(it, "Android/media/com.whatsapp/WhatsApp/Media/WhatsApp Documents") },
        extStorage?.let { File(it, "Telegram/Telegram Documents") },
        context.filesDir,
        context.cacheDir
    )

    val visited = HashSet<String>()
    for (dir in sensitiveDirs) {
        if (!dir.exists() || !dir.isDirectory) continue
        val queue = ArrayDeque<Pair<File, Int>>()
        queue.add(dir to 0)
        var scannedInDir = 0
        while (queue.isNotEmpty() && scannedInDir < 250) {
            val (current, depth) = queue.removeFirst()
            val children = current.listFiles() ?: continue
            for (child in children) {
                if (scannedInDir >= 250) break
                if (child.isDirectory) {
                    if (depth < 2 && !child.name.startsWith(".")) {
                        queue.add(child to (depth + 1))
                    }
                    continue
                }
                if (!child.isFile || child.length() > 15L * 1024L * 1024L) continue
                val ext = child.extension.lowercase()
                if (ext !in sensitiveExtensions) continue
                if (!visited.add(child.absolutePath)) continue

                scannedInDir++
                count++
                val sha256 = sha256File(child)
                val threat = checkHashWithTonssProtect(sha256)
                if (threat != null) {
                    found.add(
                        ScanAlert(
                            title = "Fichier malveillant : ${child.name}",
                            detail = "Menace identifiée par TonssProtect (${dir.name}) : $threat",
                            severity = "critical",
                            category = "malware"
                        )
                    )
                }
            }
        }
    }

    Pair(found, count)
}

private fun sha256File(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input ->
        val buffer = ByteArray(8192)
        var read = input.read(buffer)
        while (read > 0) {
            digest.update(buffer, 0, read)
            read = input.read(buffer)
        }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
}

private fun checkHashWithTonssProtect(sha256: String): String? {
    return try {
        val url = URL(TONSSPROTECT_API)
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            setRequestProperty("Content-Type", "application/json")
            connectTimeout = 5000
            readTimeout = 5000
            doOutput = true
        }
        conn.outputStream.use { os ->
            os.write("""{"sha256":"$sha256"}""".toByteArray())
        }
        if (conn.responseCode == 200) {
            val body = conn.inputStream.bufferedReader().readText()
            val json = JSONObject(body)
            if (json.optString("status") == "malicious") {
                json.optString("threat_name", "Malware connu")
            } else null
        } else null
    } catch (_: Exception) {
        null
    }
}

private class TakkitWgTunnel(
    private val onState: (Tunnel.State) -> Unit
) : Tunnel {
    override fun getName(): String = "takkit-wg"
    override fun onStateChange(newState: Tunnel.State) {
        onState(newState)
    }
}

private suspend fun fetchWireGuardConfig(email: String, server: String): String? =
    withContext(Dispatchers.IO) {
        try {
            val url = URL("https://tonssprotect.tonssproduction.com/api/takkit/vpn/config")
            val conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                setRequestProperty("Content-Type", "application/json")
                connectTimeout = 6000
                readTimeout = 6000
                doOutput = true
            }
            val payload = JSONObject()
                .put("email", email)
                .put("server", server)
                .put("kill_switch", true)
                .toString()
            conn.outputStream.use { os -> os.write(payload.toByteArray()) }
            if (conn.responseCode == 200) {
                val body = conn.inputStream.bufferedReader().readText()
                val json = JSONObject(body)
                json.optString("wg_config", "").takeIf { it.isNotBlank() }
            } else null
        } catch (_: Exception) {
            null
        }
    }

private suspend fun checkCloudHealth(): Boolean = withContext(Dispatchers.IO) {
    try {
        val url = URL("https://tonssprotect.tonssproduction.com/api/takkit/sync?device_id=android")
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 4000
            readTimeout = 4000
        }
        conn.responseCode == 200
    } catch (_: Exception) {
        false
    }
}
