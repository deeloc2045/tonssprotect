package com.tonssproduction.takkit

import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.Environment
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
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
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

data class ScanAlert(
    val title: String,
    val detail: String,
    val severity: String
)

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
            TakkitAndroidScreen()
        }
    }
}

@Composable
fun TakkitAndroidScreen() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var isScanning by remember { mutableStateOf(false) }
    var statusText by remember { mutableStateOf("Prêt pour l'analyse") }
    var alerts by remember { mutableStateOf<List<ScanAlert>>(emptyList()) }

    val bgVoid = Color(0xFF07080A)
    val bgSurface = Color(0xFF0F1116)
    val borderSubtle = Color(0xFF232834)
    val accentRed = Color(0xFFEF4444)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(bgVoid)
            .padding(20.dp)
    ) {
        Text(
            text = "TAKKIT ANTIVIRUS",
            color = Color.White,
            fontSize = 22.sp,
            fontWeight = FontWeight.Bold
        )
        Text(
            text = "TonssProtect Mobile Defense",
            color = Color(0xFFF59E0B),
            fontSize = 12.sp
        )

        Spacer(modifier = Modifier.height(20.dp))

        Button(
            onClick = {
                scope.launch {
                    isScanning = true
                    statusText = "Analyse des applications et fichiers .apk..."
                    alerts = runDeviceScan(context)
                    statusText = if (alerts.isEmpty()) {
                        "Aucune menace ou permission critique détectée."
                    } else {
                        "${alerts.size} élément(s) à vérifier."
                    }
                    isScanning = false
                }
            },
            enabled = !isScanning,
            colors = ButtonDefaults.buttonColors(containerColor = accentRed),
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier
                .fillMaxWidth()
                .height(52.dp)
        ) {
            Text(
                text = if (isScanning) "Analyse en cours..." else "Scanner mon téléphone",
                color = Color.White,
                fontWeight = FontWeight.Bold
            )
        }

        Spacer(modifier = Modifier.height(12.dp))
        Text(text = statusText, color = Color(0xFF9CA3AF), fontSize = 13.sp)
        Spacer(modifier = Modifier.height(16.dp))

        LazyColumn(
            verticalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.fillMaxSize()
        ) {
            items(alerts) { alert ->
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(bgSurface, RoundedCornerShape(12.dp))
                        .border(1.dp, borderSubtle, RoundedCornerShape(12.dp))
                        .padding(14.dp)
                ) {
                    Text(
                        text = "[${alert.severity.uppercase()}] ${alert.title}",
                        color = if (alert.severity == "critical") accentRed else Color(0xFFF59E0B),
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 14.sp
                    )
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(
                        text = alert.detail,
                        color = Color(0xFFD1D5DB),
                        fontSize = 12.sp
                    )
                }
            }
        }
    }
}

private suspend fun runDeviceScan(context: Context): List<ScanAlert> = withContext(Dispatchers.IO) {
    val found = mutableListOf<ScanAlert>()
    val pm = context.packageManager

    // 1. Audit des applications installées (hors applis système) pour permissions sensibles
    val packages = pm.getInstalledPackages(PackageManager.GET_PERMISSIONS)
    for (pkg in packages) {
        val appInfo = pkg.applicationInfo ?: continue
        val isSystem = (appInfo.flags and ApplicationInfo.FLAG_SYSTEM) != 0
        if (isSystem) continue

        val requested = pkg.requestedPermissions ?: continue
        val risky = requested.mapNotNull { SENSITIVE_PERMISSIONS[it] }
        if (risky.size >= 2) {
            val label = appInfo.loadLabel(pm).toString()
            found.add(
                ScanAlert(
                    title = "$label (${pkg.packageName})",
                    detail = "Permissions sensibles détectées : ${risky.joinToString(", ")}",
                    severity = "warning"
                )
            )
        }
    }

    // 2. Analyse des fichiers .apk dans le dossier Téléchargements
    val downloadsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
    if (downloadsDir != null && downloadsDir.exists()) {
        downloadsDir.listFiles()?.filter { it.isFile && it.extension.equals("apk", ignoreCase = true) }
            ?.forEach { apkFile ->
                val sha256 = sha256File(apkFile)
                val threat = checkHashWithTonssProtect(sha256)
                if (threat != null) {
                    found.add(
                        ScanAlert(
                            title = "APK malveillant : ${apkFile.name}",
                            detail = "Menace identifiée par TonssProtect : $threat",
                            severity = "critical"
                        )
                    )
                }
            }
    }

    found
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
        val url = URL("https://tonssprotect.tonssproduction.com/api/takkit/check-hash")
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
