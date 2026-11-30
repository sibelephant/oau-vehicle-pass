import { passesApi, vehiclesApi, type VehiclePass } from "@/lib/api";
import { useList } from "@/lib/use-list";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import QRCode from "react-native-qrcode-svg";
import {
  AlertTriangle,
  Ban,
  ClipboardList,
  Clock3,
  QrCode,
  ShieldCheck,
  Wifi,
} from "lucide-react-native";

function PassCountdown({ expiresAt }: { expiresAt: string }) {
  const exp = new Date(expiresAt);
  const now = new Date();
  const diffMs = exp.getTime() - now.getTime();
  const diffDays = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
  const diffHours = Math.max(0, Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)));

  const expired = diffMs <= 0;
  const urgent = diffDays < 3 && !expired;

  return (
    <View
      className={`rounded-xl px-4 py-2.5 mt-4 items-center ${
        expired
          ? "bg-red-900/50"
          : urgent
            ? "bg-amber-900/40"
            : "bg-[#001d40] border border-[#d4af37]/35"
      }`}
    >
      {expired && <AlertTriangle size={16} color="#f87171" />}
      {urgent && !expired && <Clock3 size={16} color="#fbbf24" />}
      <Text
        className={`text-sm font-semibold ${
          expired ? "text-red-400" : urgent ? "text-amber-400" : "text-[#f5c542]"
        }`}
      >
        {expired
          ? "Pass expired. Please renew."
          : urgent
            ? `Expires in ${diffDays}d ${diffHours}h`
            : `Valid until ${exp.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}`}
      </Text>
    </View>
  );
}

export default function QrPassScreen() {
  const {
    data: vehicles,
    loading,
    refreshing,
    onRefresh,
    reload,
  } = useList(vehiclesApi.myVehicles);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [issuing, setIssuing] = useState(false);

  const selected = vehicles[selectedIdx];
  const activePass: VehiclePass | undefined = selected?.passes?.[0];

  async function handleIssuePass() {
    if (!selected) return;
    setIssuing(true);
    try {
      await passesApi.issue(selected.id);
      await reload();
      Alert.alert("Pass Issued", "Your QR pass is ready. Show it at the campus gate.");
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Could not issue pass");
    } finally {
      setIssuing(false);
    }
  }

  return (
    <ScrollView
      className="flex-1 bg-[#001633]"
      contentContainerClassName="px-5 pb-16"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor="#d4af37"
        />
      }
    >
      <View className="pt-14 pb-4">
        <Text className="text-white text-2xl font-bold">QR Pass</Text>
        <Text className="text-amber-200/70 text-sm mt-1">
          Show this at the campus gate
        </Text>
      </View>

      {loading ? (
        <ActivityIndicator color="#d4af37" className="py-20" />
      ) : vehicles.length === 0 ? (
        <View className="items-center py-20">
          <ClipboardList size={40} color="#d4af37" style={{ marginBottom: 16 }} />
          <Text className="text-gray-400 text-center">
            Register a vehicle first to get a QR pass.
          </Text>
        </View>
      ) : (
        <>
          {/* Vehicle selector */}
          {vehicles.length > 1 && (
            <View className="mb-5">
              <Text className="text-gray-400 text-xs mb-2">Select vehicle</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View className="flex-row gap-2">
                  {vehicles.map((v, i) => (
                    <Pressable
                      key={v.id}
                      onPress={() => setSelectedIdx(i)}
                      className={`px-4 py-2.5 rounded-xl border-2 ${
                        i === selectedIdx
                          ? "border-[#d4af37] bg-[#002147]"
                          : "border-[#0d3366] bg-[#001a38]"
                      }`}
                    >
                      <Text
                        className={`font-bold tracking-wider ${i === selectedIdx ? "text-[#f5c542]" : "text-white"}`}
                      >
                        {v.plateNumber}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </ScrollView>
            </View>
          )}

          {/* QR Card */}
          <View className="bg-[#002147] rounded-3xl p-6 items-center border border-[#d4af37]/25 shadow-xl">
            {/* Plate number header */}
            <View className="bg-white rounded-xl px-5 py-2 mb-5">
              <Text className="font-black text-gray-900 text-2xl tracking-widest">
                {selected?.plateNumber}
              </Text>
            </View>

            {selected?.status !== "approved" ? (
              <View className="items-center py-10">
                <Clock3 size={38} color="#fbbf24" style={{ marginBottom: 12 }} />
                <Text className="text-gray-300 font-semibold text-center">
                  {selected?.status === "pending"
                    ? "Awaiting Approval"
                    : selected?.status === "rejected"
                      ? "Registration Rejected"
                      : "Vehicle Blacklisted"}
                </Text>
                <Text className="text-gray-500 text-sm text-center mt-2">
                  {selected?.status === "pending"
                    ? "Your vehicle registration is under review. You'll be notified once approved."
                    : selected?.rejectionReason ?? "Contact security administration."}
                </Text>
              </View>
            ) : activePass ? (
              <View className="items-center w-full">
                {activePass.qrToken ? (
                  <View className="bg-white p-4 rounded-2xl">
                    <QRCode
                      value={activePass.qrToken}
                      size={260}
                      ecl="L"
                      backgroundColor="white"
                      color="#111827"
                    />
                  </View>
                ) : (
                  <View className="bg-red-900/30 rounded-2xl p-6 items-center">
                    <Text className="text-red-400 font-semibold text-center">
                      QR token missing — try renewing your pass
                    </Text>
                  </View>
                )}

                <PassCountdown expiresAt={activePass.expiresAt} />

                {/* Renew button */}
                <Pressable
                  onPress={handleIssuePass}
                  disabled={issuing}
                  className="mt-4 py-3 px-6 rounded-xl bg-[#001633] border border-[#0d3366] active:bg-[#001a38]"
                >
                  {issuing ? (
                    <ActivityIndicator color="#d4af37" />
                  ) : (
                    <Text className="text-amber-200/90 text-sm font-semibold">Renew Pass</Text>
                  )}
                </Pressable>
              </View>
            ) : (
              <View className="items-center py-8 w-full">
                <QrCode size={48} color="#d4af37" style={{ marginBottom: 16 }} />
                <Text className="text-white font-semibold text-center mb-2">
                  No Active Pass
                </Text>
                <Text className="text-gray-400 text-sm text-center mb-6">
                  Your vehicle is approved. Generate your QR pass now.
                </Text>
                <Pressable
                  onPress={handleIssuePass}
                  disabled={issuing}
                  className="bg-[#d4af37] rounded-xl py-3.5 px-8 active:bg-[#b89628]"
                >
                  {issuing ? (
                    <ActivityIndicator color="#001633" />
                  ) : (
                    <Text className="text-[#001633] font-bold text-base">Generate QR Pass</Text>
                  )}
                </Pressable>
              </View>
            )}
          </View>

          {/* Info */}
          <View className="bg-[#002147] rounded-2xl p-4 mt-4 border border-[#0d3366]">
            <View className="gap-3">
              <View className="flex-row items-start gap-3">
                <ShieldCheck size={17} color="#d4af37" />
                <Text className="flex-1 text-gray-300 text-xs leading-5">
                  Your pass is signed and expires in 30 days.
                </Text>
              </View>
              <View className="flex-row items-start gap-3">
                <Ban size={17} color="#d4af37" />
                <Text className="flex-1 text-gray-300 text-xs leading-5">
                  The pass is tied to your vehicle record.
                </Text>
              </View>
              <View className="flex-row items-start gap-3">
                <Wifi size={17} color="#d4af37" />
                <Text className="flex-1 text-gray-300 text-xs leading-5">
                  Gate officers can scan with a local whitelist when offline.
                </Text>
              </View>
            </View>
          </View>
        </>
      )}
    </ScrollView>
  );
}
