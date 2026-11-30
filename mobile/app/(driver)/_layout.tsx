import { Tabs } from "expo-router";
import { CarFront, House, QrCode } from "lucide-react-native";

export default function DriverLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: "#001633",
          borderTopColor: "rgba(212, 175, 55, 0.2)",
          paddingBottom: 6,
          paddingTop: 6,
          height: 62,
        },
        tabBarActiveTintColor: "#d4af37",
        tabBarInactiveTintColor: "#8da4c4",
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ color, focused }) => (
            <House size={21} color={color} strokeWidth={focused ? 2.5 : 2} />
          ),
        }}
      />
      <Tabs.Screen
        name="vehicles/index"
        options={{
          title: "My Vehicles",
          tabBarIcon: ({ color, focused }) => (
            <CarFront size={21} color={color} strokeWidth={focused ? 2.5 : 2} />
          ),
        }}
      />
      <Tabs.Screen
        name="pass/index"
        options={{
          title: "QR Pass",
          tabBarIcon: ({ color, focused }) => (
            <QrCode size={21} color={color} strokeWidth={focused ? 2.5 : 2} />
          ),
        }}
      />
      <Tabs.Screen
        name="vehicles/register"
        options={{ href: null }} // hidden from tab bar, accessed via button
      />
    </Tabs>
  );
}
