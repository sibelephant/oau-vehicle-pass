import { useAuth } from "@/app/_layout";
import { gateApi, type GateDecision } from "@/lib/api";
import { offlineGate } from "@/lib/offline-gate";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Pressable,
  Text,
  TextInput,
  View,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Modal,
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import * as Haptics from "expo-haptics";
import {
  Camera,
  ClipboardList,
  Database,
  Flashlight,
  Image as ImageIcon,
  Keyboard,
  QrCode,
  RefreshCw,
  ScanLine,
} from "lucide-react-native";

type ScanMode = "qr" | "plate";

/** One of the four L-shaped corner brackets around the plate target. */
function Corner({
  side,
}: {
  side: "topLeft" | "topRight" | "bottomLeft" | "bottomRight";
}) {
  const vertical = side.startsWith("top")
    ? { top: -2 }
    : { bottom: -2 };
  const horizontal =
    side.endsWith("Left") ? { left: -2 } : { right: -2 };
  return (
    <View
      style={{
        position: "absolute",
        ...vertical,
        ...horizontal,
        width: 20,
        height: 20,
        borderTopWidth: side.startsWith("top") ? 4 : 0,
        borderBottomWidth: side.startsWith("bottom") ? 4 : 0,
        borderLeftWidth: side.endsWith("Left") ? 4 : 0,
        borderRightWidth: side.endsWith("Right") ? 4 : 0,
        borderColor: "#d4af37",
        borderTopLeftRadius: side === "topLeft" ? 12 : 0,
        borderTopRightRadius: side === "topRight" ? 12 : 0,
        borderBottomLeftRadius: side === "bottomLeft" ? 12 : 0,
        borderBottomRightRadius: side === "bottomRight" ? 12 : 0,
      }}
    />
  );
}

export default function GateScanScreen() {
  const { user, signOut } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState<ScanMode>("qr");

  // Camera & Scanning States
  const [scanning, setScanning] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [processingMessage, setProcessingMessage] = useState("Verifying…");
  const [torchOn, setTorchOn] = useState(false);
  const lastScanRef = useRef<number>(0);

  // Offline Tolerance & Local Cache State
  const [cachedWhitelistCount, setCachedWhitelistCount] = useState(0);
  const [pendingOfflineLogs, setPendingOfflineLogs] = useState(0);
  const [syncingOffline, setSyncingOffline] = useState(false);

  // Camera permissions & ref
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);

  // Plate Recognition States
  const [manualEntryVisible, setManualEntryVisible] = useState(false);
  const [plateInput, setPlateInput] = useState("");
  const [capturedImageBase64, setCapturedImageBase64] = useState<string | null>(null);
  const [confirmationModalVisible, setConfirmationModalVisible] = useState(false);
  const [detectedPlateText, setDetectedPlateText] = useState("");
  const [detectedConfidence, setDetectedConfidence] = useState(0);

  /** Single exit point to the grant/deny screen, online or from cache. */
  const showResult = (
    res: GateDecision,
    isOffline: boolean,
  ) => {
    setPendingOfflineLogs(offlineGate.getPendingCount());
    router.push({
      pathname: "/(gate)/result" as never,
      params: {
        decision: res.decision,
        reason: res.reason ?? "",
        vehicleJson: JSON.stringify(res.vehicle),
        isOffline: String(isOffline),
      },
    });
  };

  async function performCacheSync() {
    setSyncingOffline(true);
    try {
      const res = await offlineGate.syncFromServer();
      setCachedWhitelistCount(res.whitelistCount);
    } catch {
      // Offline: fall back to whatever is already cached on the device
      setCachedWhitelistCount(offlineGate.getWhitelist().length);
    } finally {
      setPendingOfflineLogs(offlineGate.getPendingCount());
      setSyncingOffline(false);
    }
  }

  useEffect(() => {
    if (!permission?.granted) {
      requestPermission();
    }
    performCacheSync();
  }, [permission?.granted, requestPermission]);

  // ─── QR Code Scan Handler ──────────────────────────────────────────────────

  const handleBarcodeScan = async ({ data }: { data: string }) => {
    // Throttle: don't re-scan within 3 seconds
    const now = Date.now();
    if (now - lastScanRef.current < 3000 || processing) return;
    lastScanRef.current = now;

    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}

    setProcessing(true);
    setProcessingMessage("Verifying QR Pass…");
    setScanning(false);

    try {
      showResult(await gateApi.scanQr(data), false);
    } catch (e: any) {
      // Fallback to local offline cache
      console.log("[GateScanner] Online verify failed, checking offline whitelist:", e?.message);
      try {
        showResult(offlineGate.verifyQrOffline(data), true);
      } catch {
        Alert.alert("Scan Error", e?.message ?? "Could not process QR code");
        setScanning(true);
      }
    } finally {
      setProcessing(false);
    }
  };

  // ─── ANPR Camera Plate Capture & Recognition ───────────────────────────────

  async function handleCaptureAndRecognizePlate() {
    if (!cameraRef.current) return;

    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    } catch {}

    setProcessing(true);
    setProcessingMessage("Capturing & analyzing plate via ANPR…");

    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.85,
        base64: true,
      });

      if (!photo?.base64) {
        Alert.alert("Capture Failed", "Could not capture image from camera.");
        return;
      }

      const base64Data = photo.base64;
      setCapturedImageBase64(base64Data);

      // Call the server ANPR recognition engine
      setProcessingMessage("Running ANPR plate recognition…");
      const anprResult = await gateApi.recognizeAnpr(base64Data);

      if (anprResult.detectedPlate) {
        setDetectedPlateText(anprResult.detectedPlate);
        setDetectedConfidence(Math.round(anprResult.confidence || 85));

        // If confidence is high and vehicle is registered, navigate directly
        if (anprResult.confidence >= 75 && anprResult.vehicle) {
          try {
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          } catch {}

          // Finalize and log the plate scan
          showResult(
            await gateApi.scanPlate(
              anprResult.detectedPlate,
              `data:image/jpeg;base64,${base64Data}`,
            ),
            false,
          );
          return;
        }

        // Otherwise open confirmation sheet for officer inspection
        setConfirmationModalVisible(true);
      } else {
        // Fallback: could not read plate clearly
        try {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        } catch {}

        Alert.alert(
          "Plate Not Clear",
          "Could not automatically detect plate text. Realign camera or enter manually.",
          [
            { text: "Try Again", style: "cancel" },
            {
              text: "Enter Manually",
              onPress: () => {
                setPlateInput("");
                setManualEntryVisible(true);
              },
            },
          ],
        );
      }
    } catch (e: any) {
      Alert.alert("ANPR Error", e?.message ?? "An error occurred during plate recognition.");
    } finally {
      setProcessing(false);
    }
  }

  // Pick photo from device gallery (testing / external camera)
  async function handlePickPhoto() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 0.85,
        base64: true,
      });

      if (!result.canceled && result.assets[0]?.base64) {
        const base64Data = result.assets[0].base64;
        setCapturedImageBase64(base64Data);
        setProcessing(true);
        setProcessingMessage("Running ANPR recognition…");

        const anprResult = await gateApi.recognizeAnpr(base64Data);
        if (anprResult.detectedPlate) {
          setDetectedPlateText(anprResult.detectedPlate);
          setDetectedConfidence(Math.round(anprResult.confidence || 85));
          setConfirmationModalVisible(true);
        } else {
          Alert.alert("ANPR", "Could not detect a license plate in this image.");
        }
      }
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Could not load photo");
    } finally {
      setProcessing(false);
    }
  }

  // Confirm and submit recognized plate
  async function handleConfirmPlate(plateToSubmit: string) {
    if (!plateToSubmit.trim()) {
      Alert.alert("Required", "Please provide a valid plate number.");
      return;
    }

    setConfirmationModalVisible(false);
    setManualEntryVisible(false);
    setProcessing(true);
    setProcessingMessage("Verifying plate authorization…");

    try {
      const result = await gateApi.scanPlate(
        plateToSubmit.trim().toUpperCase(),
        capturedImageBase64 ? `data:image/jpeg;base64,${capturedImageBase64}` : undefined,
      );

      showResult(result, false);
      setPlateInput("");
      setCapturedImageBase64(null);
    } catch (e: any) {
      // Fallback to offline plate verification
      console.log("[GateScanner] Online plate verify failed, trying offline cache:", e?.message);
      try {
        showResult(offlineGate.verifyPlateOffline(plateToSubmit.trim().toUpperCase()), true);
      } catch {
        Alert.alert("Lookup Failed", e?.message ?? "Could not verify vehicle plate");
      }
    } finally {
      setProcessing(false);
    }
  }

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-[#001229]"
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      {/* ─── Top Header ─── */}
      <View className="px-5 pt-14 pb-3 flex-row items-center justify-between">
        <View>
          <Text className="text-white text-xl font-bold tracking-tight">Gate Authentication</Text>
          <Text className="text-amber-200/70 text-xs mt-0.5">
            {user?.name || "Campus Security Officer"} · Main Gate Barrier
          </Text>
        </View>
        <View className="flex-row gap-2">
          <Pressable
            onPress={() => router.push("/(gate)/log" as never)}
            accessibilityRole="button"
            className="bg-[#002147] border border-[#0d3366] rounded-full px-4 py-2.5 active:bg-[#001a38]"
          >
            <View className="flex-row items-center gap-2">
              <ClipboardList size={15} color="#f5c542" />
              <Text className="text-[#f5c542] text-xs font-bold">Gate Log</Text>
            </View>
          </Pressable>
          <Pressable
            onPress={signOut}
            accessibilityRole="button"
            accessibilityLabel="Sign out"
            className="bg-[#002147] border border-[#0d3366] rounded-full px-3 py-2.5 active:bg-[#001a38]"
          >
            <Text className="text-gray-300 text-xs font-semibold">Sign out</Text>
          </Pressable>
        </View>
      </View>

      {/* ─── Offline Tolerance & Cache Bar ─── */}
      <View className="mx-5 mb-2.5 bg-[#001a38] border border-[#0d3366] rounded-xl px-3.5 py-2 flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <Database size={15} color="#d4af37" />
          <Text className="text-gray-300 text-xs font-medium">
            {cachedWhitelistCount} cached passes
            {pendingOfflineLogs > 0 ? ` · ${pendingOfflineLogs} pending sync` : ""}
          </Text>
        </View>

        <Pressable
          onPress={performCacheSync}
          disabled={syncingOffline}
          accessibilityRole="button"
          accessibilityState={{ disabled: syncingOffline }}
          className="bg-[#002147] border border-[#0d3366] rounded-lg px-2.5 py-1 active:bg-[#001229]"
        >
          <View className="flex-row items-center gap-1.5">
            <RefreshCw size={13} color="#f5c542" />
            <Text className="text-[#f5c542] text-[11px] font-bold">
              {syncingOffline ? "Syncing…" : "Sync"}
            </Text>
          </View>
        </Pressable>
      </View>

      {/* ─── Mode Selector (QR Pass vs ANPR Plate) ─── */}
      <View className="flex-row mx-5 bg-[#001a38] border border-[#0d3366] rounded-2xl p-1 mb-3">
        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ selected: mode === "qr" }}
          onPress={() => {
            setMode("qr");
            setScanning(true);
          }}
          className={`flex-1 py-3 rounded-xl items-center ${mode === "qr" ? "bg-[#d4af37]" : ""}`}
        >
          <View className="flex-row items-center gap-2">
            <QrCode size={16} color={mode === "qr" ? "#001229" : "#94a3b8"} />
            <Text className={`font-bold text-xs ${mode === "qr" ? "text-[#001229]" : "text-gray-400"}`}>
              QR Pass Scan
            </Text>
          </View>
        </Pressable>

        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ selected: mode === "plate" }}
          onPress={() => {
            setMode("plate");
            setScanning(true);
          }}
          className={`flex-1 py-3 rounded-xl items-center ${mode === "plate" ? "bg-[#d4af37]" : ""}`}
        >
          <View className="flex-row items-center gap-2">
            <Camera size={16} color={mode === "plate" ? "#001229" : "#94a3b8"} />
            <Text className={`font-bold text-xs ${mode === "plate" ? "text-[#001229]" : "text-gray-400"}`}>
              ANPR Plate Camera
            </Text>
          </View>
        </Pressable>
      </View>

      {/* ─── Viewfinder Area ─── */}
      <View className="flex-1 mx-5 mb-4 rounded-3xl overflow-hidden bg-black border border-[#0d3366] relative">
        {!permission?.granted ? (
          <View className="flex-1 items-center justify-center p-8 gap-4">
            <Camera size={42} color="#d4af37" />
            <Text className="text-white text-base font-bold text-center">
              Camera Permission Required
            </Text>
            <Text className="text-gray-400 text-xs text-center leading-relaxed">
              Camera access is required for real-time QR verification and Automatic Number Plate Recognition (ANPR).
            </Text>
            <Pressable
              onPress={requestPermission}
              className="bg-[#d4af37] rounded-xl px-6 py-3 mt-2 active:bg-[#b89628]"
            >
              <Text className="text-[#001229] font-bold text-sm">Grant Permission</Text>
            </Pressable>
          </View>
        ) : (
          <CameraView
            ref={cameraRef}
            style={{ flex: 1 }}
            facing="back"
            enableTorch={torchOn}
            onBarcodeScanned={mode === "qr" && scanning ? handleBarcodeScan : undefined}
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          >
            {/* Viewfinder Overlays */}
            {mode === "qr" ? (
              <View className="flex-1 items-center justify-center">
                <View
                  style={{
                    width: 250,
                    height: 250,
                    borderRadius: 20,
                    borderWidth: 2,
                    borderColor: "#d4af37",
                    backgroundColor: "rgba(0, 0, 0, 0.15)",
                  }}
                />
                <Text className="text-[#f5c542] text-xs font-semibold mt-4 bg-black/60 px-4 py-1.5 rounded-full">
                  Align driver's QR pass inside box
                </Text>
              </View>
            ) : (
              /* ANPR License Plate Target Reticle */
              <View className="flex-1 items-center justify-center">
                {/* Plate Rectangular Target Box (3:1 aspect ratio) */}
                <View
                  style={{
                    width: "84%",
                    height: 110,
                    borderRadius: 14,
                    borderWidth: 2.5,
                    borderColor: "#10b981",
                    backgroundColor: "rgba(16, 185, 129, 0.08)",
                    position: "relative",
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  {/* Corner Accent Brackets */}
                  {(["topLeft", "topRight", "bottomLeft", "bottomRight"] as const).map((side) => (
                    <Corner key={side} side={side} />
                  ))}

                  {/* Center Target Crosshair */}
                  <View className="flex-row items-center gap-2">
                    <Text className="text-[#10b981] text-xs font-mono tracking-widest font-black uppercase">
                      [ LICENSE PLATE ALIGNMENT ]
                    </Text>
                  </View>
                </View>

                <Text className="text-[#f5c542] text-xs font-semibold mt-4 bg-black/60 px-4 py-1.5 rounded-full">
                  Keep plate horizontal & well lit
                </Text>
              </View>
            )}

            {/* Quick Floating Camera Toolbar */}
            <View className="absolute top-4 right-4 flex-row gap-2">
              {/* Torch Toggle */}
              <Pressable
                onPress={() => setTorchOn((prev) => !prev)}
                accessibilityRole="button"
                accessibilityLabel={torchOn ? "Turn torch off" : "Turn torch on"}
                accessibilityState={{ selected: torchOn }}
                className={`w-10 h-10 rounded-full items-center justify-center border ${
                  torchOn
                    ? "bg-[#d4af37] border-[#d4af37]"
                    : "bg-black/60 border-white/20"
                }`}
              >
                <Flashlight size={19} color={torchOn ? "#001229" : "#f8fafc"} />
              </Pressable>

              {/* Photo Pick (ANPR mode) */}
              {mode === "plate" && (
                <Pressable
                  onPress={handlePickPhoto}
                  accessibilityRole="button"
                  accessibilityLabel="Choose a plate photo"
                  className="w-10 h-10 rounded-full items-center justify-center bg-black/60 border border-white/20"
                >
                  <ImageIcon size={19} color="#f8fafc" />
                </Pressable>
              )}
            </View>

            {/* Processing Radar Overlay */}
            {processing && (
              <View className="absolute inset-0 bg-black/75 items-center justify-center p-6 gap-3">
                <ActivityIndicator size="large" color="#d4af37" />
                <Text className="text-white text-base font-bold text-center">
                  {processingMessage}
                </Text>
                <Text className="text-amber-200/70 text-xs text-center">
                  Executing dual-channel vehicle authentication
                </Text>
              </View>
            )}
          </CameraView>
        )}
      </View>

      {/* ─── Bottom Actions for Plate ANPR ─── */}
      {mode === "plate" && (
        <View className="mx-5 mb-5 gap-2.5">
          {/* Main ANPR Trigger Button */}
          <Pressable
            onPress={handleCaptureAndRecognizePlate}
            disabled={!permission?.granted || processing}
            className="bg-[#d4af37] rounded-2xl py-4 items-center justify-center flex-row gap-2 active:bg-[#b89628] shadow-lg shadow-amber-500/20"
          >
            <ScanLine size={21} color="#001229" />
            <Text className="text-[#001229] font-black text-base tracking-wide">
              CAPTURE & RECOGNIZE PLATE
            </Text>
          </Pressable>

          {/* Manual Entry Fallback Button */}
          <Pressable
            onPress={() => {
              setPlateInput("");
              setManualEntryVisible(true);
            }}
            disabled={processing}
            className="bg-[#002147] border border-[#0d3366] rounded-xl py-3 items-center active:bg-[#001a38]"
          >
            <View className="flex-row items-center gap-2">
              <Keyboard size={16} color="#cbd5e1" />
              <Text className="text-gray-300 font-semibold text-xs">
                Enter Plate Number Manually
              </Text>
            </View>
          </Pressable>
        </View>
      )}

      {/* ─── Modal 1: Confirmation & Inspection of Detected Plate ─── */}
      <Modal
        visible={confirmationModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setConfirmationModalVisible(false)}
      >
        <View className="flex-1 bg-black/80 justify-end">
          <View className="bg-[#001a38] border-t-2 border-[#d4af37] rounded-t-3xl p-6">
            <View className="items-center mb-4">
              <View className="w-12 h-1.5 bg-gray-600 rounded-full mb-3" />
              <Text className="text-white text-lg font-bold">ANPR Plate Detection</Text>
              <Text className="text-gray-400 text-xs mt-0.5">
                Verify detected license plate before granting entry
              </Text>
            </View>

            {/* Confidence Badge */}
            <View className="flex-row justify-center mb-4">
              <View className="bg-emerald-950/80 border border-emerald-500/40 rounded-full px-3 py-1 flex-row items-center gap-1.5">
                <Text className="text-emerald-400 text-xs font-bold">
                  {detectedConfidence}% Recognition Confidence
                </Text>
              </View>
            </View>

            {/* Editable Plate Preview */}
            <View className="bg-[#001229] border border-[#0d3366] rounded-2xl p-4 mb-5 items-center">
              <Text className="text-gray-400 text-xs mb-2">Detected Plate Number</Text>
              <TextInput
                value={detectedPlateText}
                onChangeText={(t) => setDetectedPlateText(t.toUpperCase())}
                autoCapitalize="characters"
                autoCorrect={false}
                className="bg-white text-gray-900 text-center text-3xl font-black tracking-widest rounded-xl px-5 py-3 w-full border-2 border-[#d4af37]"
              />
              <Text className="text-gray-500 text-[11px] mt-2">
                Tap text above to edit if any character was misread
              </Text>
            </View>

            {/* Action buttons */}
            <View className="flex-row gap-3">
              <Pressable
                onPress={() => setConfirmationModalVisible(false)}
                className="flex-1 bg-[#002147] border border-[#0d3366] rounded-xl py-3.5 items-center"
              >
                <Text className="text-gray-300 font-bold text-sm">Cancel</Text>
              </Pressable>

              <Pressable
                onPress={() => handleConfirmPlate(detectedPlateText)}
                className="flex-1 bg-[#d4af37] rounded-xl py-3.5 items-center active:bg-[#b89628]"
              >
                <Text className="text-[#001229] font-black text-sm">VERIFY & PROCEED →</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─── Modal 2: Manual Plate Input Sheet ─── */}
      <Modal
        visible={manualEntryVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setManualEntryVisible(false)}
      >
        <View className="flex-1 bg-black/80 justify-end">
          <View className="bg-[#001a38] border-t-2 border-[#d4af37] rounded-t-3xl p-6">
            <View className="items-center mb-4">
              <View className="w-12 h-1.5 bg-gray-600 rounded-full mb-3" />
              <Text className="text-white text-lg font-bold">Manual Plate Lookup</Text>
              <Text className="text-gray-400 text-xs mt-0.5">
                Type vehicle plate number for fallback verification
              </Text>
            </View>

            <TextInput
              placeholder="e.g. ABC 123 XY"
              placeholderTextColor="#64748b"
              value={plateInput}
              onChangeText={(t) => setPlateInput(t.toUpperCase())}
              autoCapitalize="characters"
              autoCorrect={false}
              autoFocus
              className="bg-white text-gray-900 text-center text-3xl font-black tracking-widest rounded-2xl px-5 py-4 w-full border-2 border-[#d4af37] mb-5"
            />

            <View className="flex-row gap-3">
              <Pressable
                onPress={() => setManualEntryVisible(false)}
                className="flex-1 bg-[#002147] border border-[#0d3366] rounded-xl py-3.5 items-center"
              >
                <Text className="text-gray-300 font-bold text-sm">Cancel</Text>
              </Pressable>

              <Pressable
                onPress={() => handleConfirmPlate(plateInput)}
                disabled={!plateInput.trim()}
                className="flex-1 bg-[#d4af37] rounded-xl py-3.5 items-center active:bg-[#b89628]"
              >
                <Text className="text-[#001229] font-black text-sm">LOOKUP VEHICLE →</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}
