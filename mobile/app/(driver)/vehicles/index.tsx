import { vehiclesApi, type Vehicle } from "@/lib/api";
import { useList } from "@/lib/use-list";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { Ban, CarFront, CircleCheck, CircleX, Clock3 } from "lucide-react-native";

const STATUS_INFO = {
  approved: { label: "Approved", color: "text-emerald-400", bg: "bg-emerald-900/40", icon: CircleCheck },
  pending: { label: "Pending Review", color: "text-amber-400", bg: "bg-amber-900/30", icon: Clock3 },
  rejected: { label: "Rejected", color: "text-red-400", bg: "bg-red-900/30", icon: CircleX },
  blacklisted: { label: "Blacklisted", color: "text-red-600", bg: "bg-red-950", icon: Ban },
};

function VehicleCard({ vehicle }: { vehicle: Vehicle }) {
  const info = STATUS_INFO[vehicle.status] ?? STATUS_INFO.pending;
  const StatusIcon = info.icon;
  const activePass = vehicle.passes?.[0];

  return (
    <View className={`rounded-2xl p-5 mb-4 border border-[#0d3366] ${info.bg}`}>
      {/* Plate + status */}
      <View className="flex-row items-center justify-between mb-3">
        <View className="bg-white rounded-lg px-3 py-1">
          <Text className="font-bold text-gray-900 text-lg tracking-widest">
            {vehicle.plateNumber}
          </Text>
        </View>
        <View className="flex-row items-center gap-1.5">
          <StatusIcon size={16} color={vehicle.status === "approved" ? "#34d399" : vehicle.status === "pending" ? "#fbbf24" : "#f87171"} />
          <Text className={`${info.color} text-sm font-semibold`}>
            {info.label}
          </Text>
        </View>
      </View>

      {/* Details */}
      <View className="flex-row flex-wrap gap-3">
        <Detail label="Category" value={vehicle.category} />
        {vehicle.make && <Detail label="Make" value={vehicle.make} />}
        {vehicle.model && <Detail label="Model" value={vehicle.model} />}
        {vehicle.color && <Detail label="Color" value={vehicle.color} />}
      </View>

      {vehicle.status === "rejected" && vehicle.rejectionReason && (
        <View className="mt-3 bg-red-950/60 rounded-xl p-3">
          <Text className="text-red-400 text-sm">
            Reason: {vehicle.rejectionReason}
          </Text>
        </View>
      )}

      {/* Pass info */}
      {activePass && (
        <View className="mt-3 bg-[#002147] border border-[#d4af37]/35 rounded-xl p-3">
          <Text className="text-[#f5c542] text-xs font-semibold">
            Pass valid until:{" "}
            {new Date(activePass.expiresAt).toLocaleDateString("en-NG", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </Text>
        </View>
      )}
    </View>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View>
      <Text className="text-gray-500 text-xs">{label}</Text>
      <Text className="text-white text-sm capitalize font-medium">{value}</Text>
    </View>
  );
}

export default function VehiclesListScreen() {
  const { data: vehicles, loading, refreshing, error, onRefresh, reload } =
    useList(vehiclesApi.myVehicles);

  return (
    <ScrollView
      className="flex-1 bg-[#001633]"
      contentContainerClassName="px-5 pb-10"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor="#d4af37"
        />
      }
    >
      <View className="pt-14 pb-4">
        <Text className="text-white text-2xl font-bold">My Vehicles</Text>
        <Text className="text-gray-400 text-sm mt-1">
          {vehicles.length} vehicle{vehicles.length !== 1 ? "s" : ""} registered
        </Text>
      </View>

      {loading ? (
        <ActivityIndicator color="#d4af37" className="py-16" />
      ) : error && vehicles.length === 0 ? (
        <View className="items-center py-20">
          <Text className="text-red-400 text-center mb-4">{error}</Text>
          <Pressable
            onPress={reload}
            className="px-5 py-3 rounded-xl bg-[#d4af37]"
          >
            <Text className="text-[#001633] font-bold">Try again</Text>
          </Pressable>
        </View>
      ) : vehicles.length === 0 ? (
        <View className="items-center py-20">
          <CarFront size={44} color="#d4af37" style={{ marginBottom: 16 }} />
          <Text className="text-gray-400 text-center">
            No vehicles yet. Register one from the Home tab.
          </Text>
        </View>
      ) : (
        vehicles.map((v) => <VehicleCard key={v.id} vehicle={v} />)
      )}
    </ScrollView>
  );
}
