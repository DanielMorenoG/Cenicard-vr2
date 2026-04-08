import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import React, { useEffect, useState } from "react";
import { Alert, Image, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../context/AuthContext";
import styles from "../css/Barrasup";
import { supabase } from "../lib/supabase";

const Barrasup = () => {
  const { usuario, cerrarSesion } = useAuth();
  const navigation = useNavigation<any>();
  const [notifCount, setNotifCount] = useState(0);

  useEffect(() => {
    if (!usuario) return;

    supabase
      .from("notificaciones")
      .select("id", { count: "exact", head: true })
      .eq("usuario_id", usuario.id)
      .eq("leida", false)
      .then(({ count }) => setNotifCount(count ?? 0));

    const channel = supabase
      .channel("barrasup-notifs-" + usuario.id)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notificaciones",
          filter: `usuario_id=eq.${usuario.id}`,
        },
        () => setNotifCount((prev) => prev + 1),
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "notificaciones",
          filter: `usuario_id=eq.${usuario.id}`,
        },
        () => {
          supabase
            .from("notificaciones")
            .select("id", { count: "exact", head: true })
            .eq("usuario_id", usuario.id)
            .eq("leida", false)
            .then(({ count }) => setNotifCount(count ?? 0));
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [usuario?.id]);

  const handleLogout = () => {
    Alert.alert("Cerrar sesión", "¿Estás seguro que deseas cerrar sesión?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Cerrar sesión",
        style: "destructive",
        onPress: async () => {
          await cerrarSesion();
          // El split navigator detecta session=null y muestra AuthNavigator automáticamente
        },
      },
    ]);
  };

  return (
    <SafeAreaView edges={["top"]} style={styles.safeArea}>
      <View style={styles.container}>
        {/* Izquierda: ícono + título (toca para editar perfil) */}
        <TouchableOpacity
          style={styles.left}
          onPress={() => navigation.navigate("EditarPerfil")}
          activeOpacity={0.7}
        >
          <View style={styles.iconWrapper}>
            <Ionicons name="person-outline" size={22} color="#fff" />
          </View>
          <View style={styles.titleBlock}>
            <Text style={styles.title}>
              {usuario
                ? `${usuario.primer_nombre} ${usuario.primer_apellido}`
                : "Cenicard"}
            </Text>
            <Text style={styles.subtitle}>
              {usuario?.rol?.toUpperCase() ?? "CARNÉ DIGITAL"} · Editar perfil
            </Text>
          </View>
        </TouchableOpacity>

        {/* Derecha: badge + logout */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          {notifCount > 0 && (
            <View
              style={{
                backgroundColor: "#E53935",
                borderRadius: 12,
                minWidth: 22,
                height: 22,
                justifyContent: "center",
                alignItems: "center",
                paddingHorizontal: 6,
              }}
            >
              <Text style={{ color: "#fff", fontSize: 11, fontWeight: "800" }}>
                {notifCount > 99 ? "99+" : notifCount}
              </Text>
            </View>
          )}

          <Image
            source={require("../Img/logo_verde.png")}
            style={{ width: 38, height: 38 }}
            resizeMode="contain"
          />

          <TouchableOpacity
            onPress={handleLogout}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Ionicons name="log-out-outline" size={26} color="#C62828" />
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
};

export default Barrasup;
