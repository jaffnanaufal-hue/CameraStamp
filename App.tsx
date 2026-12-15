import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Location from "expo-location";
import * as MediaLibrary from "expo-media-library";
import * as Sharing from "expo-sharing";
import { File as FSFile, Paths } from "expo-file-system";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { captureRef } from "react-native-view-shot";
import { SafeAreaView } from "react-native-safe-area-context";

/* ----------------------------- Types & helpers ---------------------------- */

interface WeatherInfo {
  temperature: number;
  weatherLabel: string;
}

interface HistoryItem {
  id: string;
  uri: string;
  note: string;
  createdAt: string; // ISO
  location: string;
  weather: string;
  savedToGallery: boolean;
}

type FlashMode = "off" | "on" | "auto";

const HISTORY_KEY = "stamp_history_v1";
const MAX_HISTORY = 50;
const ZOOM_PRESETS = [
  { label: "1x", value: 0 },
  { label: "2x", value: 0.25 },
  { label: "3x", value: 0.5 },
];
const FLASH_LABEL: Record<FlashMode, string> = {
  off: "⚡ Off",
  on: "⚡ On",
  auto: "⚡ Auto",
};
const GRID_SIZE = (Dimensions.get("window").width - 12 * 2 - 6 * 2) / 3;

function mapWeatherCode(code: number): string {
  if (code === 0) return "Cerah";
  if ([1, 2].includes(code)) return "Cerah Berawan";
  if (code === 3) return "Berawan";
  if ([45, 48].includes(code)) return "Berkabut";
  if ([51, 53, 55, 56, 57].includes(code)) return "Gerimis";
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "Hujan";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "Salju";
  if ([95, 96, 99].includes(code)) return "Badai Petir";
  return "Tidak Diketahui";
}

function formatDateTime(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

// Salin hasil capture dari cache ke folder dokumen agar tidak hilang.
// Dibungkus try/catch: kalau gagal, pakai URI aslinya.
function persistCopy(uri: string): string {
  try {
    const dest = new FSFile(Paths.document, `stamp_${Date.now()}.jpg`);
    new FSFile(uri).copy(dest);
    return dest.uri;
  } catch (e) {
    console.warn("Gagal menyalin file permanen:", e);
    return uri;
  }
}

function removeFile(uri: string) {
  try {
    new FSFile(uri).delete();
  } catch {
    // abaikan
  }
}

/* --------------------------------- App ----------------------------------- */

export default function App() {
  const cameraRef = useRef<CameraView | null>(null);
  const stampedPhotoRef = useRef<View | null>(null);

  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

  const [screen, setScreen] = useState<"camera" | "history">("camera");
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [capturedAt, setCapturedAt] = useState<Date>(new Date());
  const [locationText, setLocationText] = useState<string>(
    "Mengambil lokasi...",
  );
  const [coordsText, setCoordsText] = useState<string>("");
  const [weather, setWeather] = useState<WeatherInfo | null>(null);
  const [loadingMeta, setLoadingMeta] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [facing, setFacing] = useState<"back" | "front">("back");

  const capturingRef = useRef<boolean>(false);
  const [capturing, setCapturing] = useState<boolean>(false);

  const [flash, setFlash] = useState<FlashMode>("off");
  const [zoom, setZoom] = useState<number>(0);
  const [note, setNote] = useState<string>("");

  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [selected, setSelected] = useState<HistoryItem | null>(null);

  /* ------------------------------ Riwayat ------------------------------ */

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(HISTORY_KEY);
        if (raw) setHistory(JSON.parse(raw));
      } catch (e) {
        console.warn("Gagal memuat riwayat:", e);
      }
    })();
  }, []);

  const persistHistory = async (items: HistoryItem[]) => {
    setHistory(items);
    try {
      await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(items));
    } catch (e) {
      console.warn("Gagal menyimpan riwayat:", e);
    }
  };

  const addHistory = async (item: HistoryItem) => {
    const next = [item, ...history];
    const overflow = next.slice(MAX_HISTORY);
    overflow.forEach((o) => removeFile(o.uri));
    await persistHistory(next.slice(0, MAX_HISTORY));
  };

  const deleteHistory = (item: HistoryItem) => {
    Alert.alert(
      "Hapus foto?",
      "Foto di riwayat aplikasi akan dihapus (salinan di galeri tidak ikut terhapus).",
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: async () => {
            removeFile(item.uri);
            await persistHistory(history.filter((h) => h.id !== item.id));
            setSelected(null);
          },
        },
      ],
    );
  };

  const shareItem = async (item: HistoryItem) => {
    try {
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(item.uri, { mimeType: "image/jpeg" });
      }
    } catch (e) {
      Alert.alert("Gagal", "Tidak bisa membagikan foto ini.");
    }
  };

  /* ------------------------ Lokasi & cuaca ------------------------ */

  const fetchLocationAndWeather = useCallback(async () => {
    setLoadingMeta(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setLocationText("Izin lokasi ditolak");
        return;
      }

      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const { latitude, longitude } = pos.coords;
      setCoordsText(`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);

      const places = await Location.reverseGeocodeAsync({
        latitude,
        longitude,
      });
      if (places.length > 0) {
        const p = places[0];
        const parts = [p.street, p.district || p.subregion, p.city || p.region]
          .filter(Boolean)
          .slice(0, 3);
        setLocationText(parts.join(", ") || "Lokasi Terdeteksi");
      } else {
        setLocationText("Lokasi Terdeteksi");
      }

      const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${latitude}` +
        `&longitude=${longitude}&current=temperature_2m,weather_code&timezone=auto`;
      const res = await fetch(url);
      const data = await res.json();
      if (data?.current) {
        setWeather({
          temperature: Math.round(data.current.temperature_2m),
          weatherLabel: mapWeatherCode(data.current.weather_code),
        });
      }
    } catch (err) {
      console.error(err);
      setLocationText("Gagal memuat lokasi/cuaca");
    } finally {
      setLoadingMeta(false);
    }
  }, []);

  useEffect(() => {
    fetchLocationAndWeather();
  }, [fetchLocationAndWeather]);

  useEffect(() => {
    if (photoUri) return;
    const timer = setInterval(() => setCapturedAt(new Date()), 1000);
    return () => clearInterval(timer);
  }, [photoUri]);

  /* ---------------------------- Aksi kamera ---------------------------- */

  const cycleFlash = () =>
    setFlash((f) => (f === "off" ? "on" : f === "on" ? "auto" : "off"));

  const handleTakePhoto = async () => {
    // Abaikan tap berikutnya selama foto sebelumnya masih diproses
    if (capturingRef.current || !cameraRef.current) return;
    capturingRef.current = true;
    setCapturing(true);
    try {
      const picture = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        skipProcessing: false,
      });
      if (picture?.uri) {
        setCapturedAt(new Date());
        setNote("");
        setPhotoUri(picture.uri);
      }
    } catch (e: any) {
      console.error("takePictureAsync gagal:", e);
      Alert.alert("Error", `Gagal mengambil foto.\n${e?.message ?? ""}`);
    } finally {
      capturingRef.current = false;
      setCapturing(false);
    }
  };

  const weatherText = loadingMeta
    ? "⏳ Memuat cuaca..."
    : weather
      ? `🌡️ ${weather.temperature}°C • ☁️ ${weather.weatherLabel}`
      : "⚠️ Cuaca tidak tersedia";

  const handleSaveStampedPhoto = async () => {
    if (!stampedPhotoRef.current) return;
    try {
      setSaving(true);

      // 1) Gabungkan foto + stempel (+ catatan) jadi satu gambar
      const capturedUri = await captureRef(stampedPhotoRef, {
        format: "jpg",
        quality: 0.92,
      });
      const uri = persistCopy(capturedUri);

      // 2) Coba simpan ke galeri (writeOnly + photo saja)
      let savedToGallery = false;
      try {
        const res = await MediaLibrary.requestPermissionsAsync(true, ["photo"]);
        if (res.granted) {
          await MediaLibrary.saveToLibraryAsync(uri);
          savedToGallery = true;
        }
      } catch (permErr) {
        console.warn("Simpan ke galeri tidak tersedia:", permErr);
      }

      // 3) Catat ke riwayat
      await addHistory({
        id: `${Date.now()}`,
        uri,
        note: note.trim(),
        createdAt: capturedAt.toISOString(),
        location: locationText,
        weather: weatherText,
        savedToGallery,
      });

      if (savedToGallery) {
        Alert.alert(
          "Berhasil",
          "Foto beserta jam, lokasi, dan cuaca tersimpan ke galeri.",
        );
      } else if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: "image/jpeg",
          dialogTitle: "Simpan atau bagikan foto",
        });
      } else {
        Alert.alert(
          "Tersimpan di riwayat",
          "Foto disimpan di riwayat aplikasi.",
        );
      }

      setPhotoUri(null);
      setNote("");
    } catch (e) {
      console.error(e);
      Alert.alert("Error", "Gagal menyimpan foto.");
    } finally {
      setSaving(false);
    }
  };

  /* ------------------------------ Komponen ------------------------------ */

  const renderStamp = (withNote: boolean) => (
    <View style={styles.stampCard}>
      <Text style={styles.stampTime}>🕒 {formatDateTime(capturedAt)}</Text>
      <Text style={styles.stampLocation}>📍 {locationText}</Text>
      {!!coordsText && <Text style={styles.stampCoords}>🧭 {coordsText}</Text>}
      <Text style={styles.stampWeather}>{weatherText}</Text>
      {withNote && !!note.trim() && (
        <Text style={styles.stampNote}>📝 {note.trim()}</Text>
      )}
    </View>
  );

  /* ------------------------------- Render ------------------------------- */

  if (!cameraPermission) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#fff" />
      </View>
    );
  }

  if (!cameraPermission.granted) {
    return (
      <View style={styles.center}>
        <Text style={styles.permText}>Aplikasi membutuhkan izin kamera.</Text>
        <TouchableOpacity style={styles.btn} onPress={requestCameraPermission}>
          <Text style={styles.btnText}>Berikan Izin Kamera</Text>
        </TouchableOpacity>
      </View>
    );
  }

  /* --------------------------- Layar Riwayat --------------------------- */

  if (screen === "history") {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.historyHeader}>
          <TouchableOpacity
            style={styles.smallBtn}
            onPress={() => setScreen("camera")}
          >
            <Text style={styles.smallBtnText}>← Kamera</Text>
          </TouchableOpacity>
          <Text style={styles.historyTitle}>Riwayat ({history.length})</Text>
          <View style={{ width: 80 }} />
        </View>

        {history.length === 0 ? (
          <View style={styles.center}>
            <Text style={styles.permText}>
              Belum ada foto. Ambil foto dulu, ya.
            </Text>
          </View>
        ) : (
          <FlatList
            data={history}
            keyExtractor={(i) => i.id}
            numColumns={3}
            contentContainerStyle={{ padding: 12 }}
            columnWrapperStyle={{ gap: 6, marginBottom: 6 }}
            renderItem={({ item }) => (
              <TouchableOpacity onPress={() => setSelected(item)}>
                <Image source={{ uri: item.uri }} style={styles.gridImage} />
                {item.savedToGallery && <Text style={styles.gridBadge}>✓</Text>}
              </TouchableOpacity>
            )}
          />
        )}

        <Modal
          visible={!!selected}
          animationType="slide"
          onRequestClose={() => setSelected(null)}
        >
          {selected && (
            <SafeAreaView style={styles.container}>
              <Image
                source={{ uri: selected.uri }}
                style={styles.detailImage}
                resizeMode="contain"
              />
              <View style={styles.detailInfo}>
                <Text style={styles.stampTime}>
                  🕒 {formatDateTime(new Date(selected.createdAt))}
                </Text>
                <Text style={styles.stampLocation}>📍 {selected.location}</Text>
                <Text style={styles.stampWeather}>{selected.weather}</Text>
                {!!selected.note && (
                  <Text style={styles.stampNote}>📝 {selected.note}</Text>
                )}
                <Text style={styles.stampCoords}>
                  {selected.savedToGallery
                    ? "✓ Tersimpan di galeri"
                    : "Hanya di riwayat aplikasi"}
                </Text>
              </View>
              <View style={styles.actionRow}>
                <TouchableOpacity
                  style={[styles.actionBtn, styles.retakeBtn]}
                  onPress={() => setSelected(null)}
                >
                  <Text style={styles.btnText}>Tutup</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionBtn, styles.saveBtn]}
                  onPress={() => shareItem(selected)}
                >
                  <Text style={styles.btnText}>Bagikan</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionBtn, styles.deleteBtn]}
                  onPress={() => deleteHistory(selected)}
                >
                  <Text style={styles.btnText}>Hapus</Text>
                </TouchableOpacity>
              </View>
            </SafeAreaView>
          )}
        </Modal>
      </SafeAreaView>
    );
  }

  /* ----------------------------- Layar Kamera ----------------------------- */

  return (
    <SafeAreaView style={styles.container}>
      {!photoUri ? (
        <View style={styles.cameraWrapper}>
          <View style={styles.cameraArea}>
            <CameraView
              ref={cameraRef}
              style={StyleSheet.absoluteFill}
              facing={facing}
              flash={flash}
              zoom={zoom}
            />

            <View style={styles.topBar}>
              <TouchableOpacity style={styles.smallBtn} onPress={cycleFlash}>
                <Text style={styles.smallBtnText}>{FLASH_LABEL[flash]}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.smallBtn}
                onPress={() =>
                  setFacing((p) => (p === "back" ? "front" : "back"))
                }
              >
                <Text style={styles.smallBtnText}>🔄 Kamera</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.smallBtn}
                onPress={fetchLocationAndWeather}
              >
                <Text style={styles.smallBtnText}>📍 Info</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.smallBtn}
                onPress={() => setScreen("history")}
              >
                <Text style={styles.smallBtnText}>🖼 Riwayat</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.bottomOverlay} pointerEvents="box-none">
              <View style={styles.zoomRow}>
                {ZOOM_PRESETS.map((z) => (
                  <TouchableOpacity
                    key={z.label}
                    style={[
                      styles.zoomChip,
                      zoom === z.value && styles.zoomChipActive,
                    ]}
                    onPress={() => setZoom(z.value)}
                  >
                    <Text style={styles.smallBtnText}>{z.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View pointerEvents="none">{renderStamp(false)}</View>
            </View>
          </View>

          <View style={styles.controls}>
            <TouchableOpacity
              style={[styles.captureBtn, capturing && { opacity: 0.5 }]}
              onPress={handleTakePhoto}
              disabled={capturing}
            >
              {capturing ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <View style={styles.captureInner} />
              )}
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View style={styles.previewContainer}>
            {/* Area yang di-capture menjadi satu gambar utuh */}
            <View
              ref={stampedPhotoRef}
              collapsable={false}
              style={styles.stampedFrame}
            >
              <Image
                source={{ uri: photoUri }}
                style={styles.previewImage}
                resizeMode="cover"
              />
              {renderStamp(true)}
            </View>

            <TextInput
              style={styles.noteInput}
              value={note}
              onChangeText={setNote}
              placeholder="Tambah catatan (opsional), mis. Pengecekan area A"
              placeholderTextColor="#94a3b8"
              maxLength={120}
              editable={!saving}
            />

            <View style={styles.actionRow}>
              <TouchableOpacity
                style={[styles.actionBtn, styles.retakeBtn]}
                onPress={() => {
                  setPhotoUri(null);
                  setNote("");
                }}
                disabled={saving}
              >
                <Text style={styles.btnText}>Ulangi</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionBtn, styles.saveBtn]}
                onPress={handleSaveStampedPhoto}
                disabled={saving}
              >
                <Text style={styles.btnText}>
                  {saving ? "Menyimpan..." : "Simpan ke Galeri"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

/* -------------------------------- Styles --------------------------------- */

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  center: {
    flex: 1,
    backgroundColor: "#111",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  permText: {
    color: "#fff",
    fontSize: 16,
    marginBottom: 16,
    textAlign: "center",
  },
  cameraWrapper: { flex: 1 },
  cameraArea: { flex: 1, overflow: "hidden" },
  topBar: {
    position: "absolute",
    top: 12,
    left: 12,
    right: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 6,
  },
  bottomOverlay: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 16,
    gap: 10,
  },
  zoomRow: { flexDirection: "row", justifyContent: "center", gap: 8 },
  zoomChip: {
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
  },
  zoomChipActive: { backgroundColor: "#0284c7" },
  smallBtn: {
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
  },
  smallBtnText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  stampCard: {
    backgroundColor: "rgba(15, 23, 42, 0.78)",
    borderRadius: 12,
    padding: 12,
    borderLeftWidth: 4,
    borderLeftColor: "#38bdf8",
    gap: 4,
  },
  stampTime: { color: "#f8fafc", fontSize: 14, fontWeight: "700" },
  stampLocation: { color: "#e2e8f0", fontSize: 13 },
  stampCoords: { color: "#94a3b8", fontSize: 11 },
  stampWeather: { color: "#7dd3fc", fontSize: 13, fontWeight: "600" },
  stampNote: { color: "#fde68a", fontSize: 13, fontWeight: "600" },
  controls: {
    height: 100,
    backgroundColor: "#000",
    alignItems: "center",
    justifyContent: "center",
  },
  captureBtn: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 4,
    borderColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  captureInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: "#fff",
  },
  previewContainer: { flex: 1, justifyContent: "space-between", padding: 12 },
  stampedFrame: {
    flex: 1,
    borderRadius: 14,
    overflow: "hidden",
    justifyContent: "flex-end",
    padding: 14,
    position: "relative",
  },
  previewImage: {
    ...StyleSheet.absoluteFillObject,
    width: "100%",
    height: "100%",
  },
  noteInput: {
    backgroundColor: "#1e293b",
    color: "#fff",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 12,
    fontSize: 14,
  },
  actionRow: {
    flexDirection: "row",
    gap: 12,
    paddingTop: 12,
    paddingHorizontal: 12,
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: "center",
  },
  retakeBtn: { backgroundColor: "#334155" },
  saveBtn: { backgroundColor: "#0284c7" },
  deleteBtn: { backgroundColor: "#b91c1c" },
  btn: {
    backgroundColor: "#0284c7",
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 10,
  },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  historyHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 12,
  },
  historyTitle: { color: "#fff", fontSize: 17, fontWeight: "700" },
  gridImage: {
    width: GRID_SIZE,
    height: GRID_SIZE,
    borderRadius: 8,
    backgroundColor: "#1e293b",
  },
  gridBadge: {
    position: "absolute",
    right: 6,
    bottom: 6,
    color: "#fff",
    backgroundColor: "#16a34a",
    borderRadius: 9,
    width: 18,
    height: 18,
    textAlign: "center",
    fontSize: 12,
    fontWeight: "700",
    overflow: "hidden",
  },
  detailImage: { flex: 1, backgroundColor: "#000" },
  detailInfo: { padding: 14, gap: 4, backgroundColor: "#0f172a" },
});
