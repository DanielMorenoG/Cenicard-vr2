import * as ImagePicker from "expo-image-picker";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import styles from "../css/Registro";
import { supabase } from "../lib/supabase";
import { uploadFoto } from "../lib/uploadFoto";

const { width } = Dimensions.get("window");

const CLAVES_ROL: Record<string, string> = {
  Soy_SenaF: "funcionario",
  Soy_SenaC: "contratista",
  Soy_SenaAD: "admin",
};

const Registro = ({ navigation }: any) => {
  const [form, setForm] = useState({
    primerNombre: "",
    segundoNombre: "",
    primerApellido: "",
    segundoApellido: "",
    cc: "",
    celular: "",
    correo: "",
    contrasena: "",
    confirmarContrasena: "",
    codigoFicha: "",
    centroFormacion: "",
    rh: "",
    palabraClave: "",
  });
  const [fotoUri, setFotoUri] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  const set = (campo: string, valor: string) =>
    setForm((prev) => ({ ...prev, [campo]: valor }));

  const seleccionarFoto = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permiso requerido", "Necesitamos acceso a tu galería.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [3, 4], // aspect fijo evita el bug de Android que bloquea el botón Aceptar
      quality: 1,
    });
    if (!result.canceled) setFotoUri(result.assets[0].uri);
  };

  const subirFoto = async (userId: string): Promise<string | null> => {
    if (!fotoUri) return null;
    return await uploadFoto(fotoUri, userId);
  };

  const handleRegistro = async () => {
    const {
      primerNombre,
      primerApellido,
      cc,
      correo,
      contrasena,
      confirmarContrasena,
      codigoFicha,
      centroFormacion,
      rh,
      palabraClave,
    } = form;

    if (
      !primerNombre ||
      !primerApellido ||
      !cc ||
      !correo ||
      !contrasena ||
      !centroFormacion ||
      !rh
    ) {
      Alert.alert(
        "Campos requeridos",
        "Completa todos los campos marcados con *.",
      );
      return;
    }
    if (contrasena !== confirmarContrasena) {
      Alert.alert(
        "Contraseñas no coinciden",
        "Verifica que ambas contraseñas sean iguales.",
      );
      return;
    }
    if (contrasena.length < 6) {
      Alert.alert(
        "Contraseña débil",
        "La contraseña debe tener mínimo 6 caracteres.",
      );
      return;
    }

    const rolDetectado = CLAVES_ROL[palabraClave.trim()] ?? null;
    const esPersonalSena = rolDetectado !== null;
    const rol = esPersonalSena ? rolDetectado : "aprendiz";

    if (!esPersonalSena && !codigoFicha.trim()) {
      Alert.alert(
        "Código de ficha requerido",
        "Los aprendices deben ingresar su número de ficha.",
      );
      return;
    }

    setCargando(true);
    try {
      let fichaId: number | null = null;
      let fechaVencimiento: string | null = null;

      if (!esPersonalSena) {
        const { data: fichaData, error: fichaErr } = await supabase
          .from("fichas")
          .select("id, cupos_maximos, fecha_inicio")
          .eq("codigo_ficha", codigoFicha.trim())
          .eq("activa", true)
          .single();

        if (fichaErr || !fichaData) {
          Alert.alert(
            "Ficha no encontrada",
            "El código de ficha no existe o no está activo.\nVerifica con tu instructor.",
          );
          return;
        }

        const { count } = await supabase
          .from("usuarios")
          .select("id", { count: "exact", head: true })
          .eq("ficha_id", fichaData.id)
          .eq("rol", "aprendiz")
          .eq("activo", true);

        if ((count ?? 0) >= 38) {
          Alert.alert(
            "Ficha llena",
            "Esta ficha ya tiene 38 aprendices registrados.\nComunícate con tu instructor.",
          );
          return;
        }

        fichaId = fichaData.id;
        const hoy = new Date();
        hoy.setFullYear(hoy.getFullYear() + 2);
        fechaVencimiento = hoy.toISOString().split("T")[0];
      }

      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: correo.trim().toLowerCase(),
        password: contrasena,
        options: { data: { primer_nombre: primerNombre.trim() } },
      });

      if (authError || !authData.user) {
        Alert.alert(
          "Error al registrar",
          authError?.message?.includes("already registered")
            ? "Este correo ya tiene una cuenta. Intenta iniciar sesión."
            : (authError?.message ?? "Intenta de nuevo."),
        );
        return;
      }

      const userId = authData.user.id;

      const perfilData = {
        id: userId,
        primer_nombre: primerNombre.trim(),
        segundo_nombre: form.segundoNombre.trim() || null,
        primer_apellido: primerApellido.trim(),
        segundo_apellido: form.segundoApellido.trim() || null,
        numero_cc: cc.trim(),
        correo: correo.trim().toLowerCase(),
        celular: form.celular.trim() || null,
        rol,
        ficha_id: fichaId,
        centro_formacion: centroFormacion.trim(),
        regional: "Regional Distrito Capital",
        rh: rh.trim().toUpperCase(),
        fecha_vencimiento_carne: fechaVencimiento,
        estado_carne: "activo",
        carnet_trasero_completado: false,
        activo: true,
      };

      const { error: insertError } = await supabase
        .from("usuarios")
        .upsert(perfilData, { onConflict: "id", ignoreDuplicates: false });

      if (insertError) {
        await supabase
          .from("usuarios")
          .update({
            primer_nombre: perfilData.primer_nombre,
            segundo_nombre: perfilData.segundo_nombre,
            primer_apellido: perfilData.primer_apellido,
            segundo_apellido: perfilData.segundo_apellido,
            numero_cc: perfilData.numero_cc,
            celular: perfilData.celular,
            rol: perfilData.rol,
            ficha_id: perfilData.ficha_id,
            centro_formacion: perfilData.centro_formacion,
            regional: perfilData.regional,
            rh: perfilData.rh,
            fecha_vencimiento_carne: perfilData.fecha_vencimiento_carne,
            estado_carne: "activo",
          })
          .eq("id", userId);
      }

      const fotoUrl = await subirFoto(userId);
      if (fotoUrl) {
        await supabase
          .from("usuarios")
          .update({ foto_url: fotoUrl })
          .eq("id", userId);
      }

      await supabase.from("notificaciones").insert({
        usuario_id: userId,
        tipo: "registro_exitoso",
        titulo: "¡Bienvenido a CeniCard!",
        descripcion: "Tu cuenta ha sido creada exitosamente.",
        icono: "checkmark-circle-outline",
      });

      const mensajes: Record<string, string> = {
        aprendiz: "Tu cuenta de aprendiz fue creada. Ya puedes iniciar sesión.",
        funcionario: "Bienvenido funcionario SENA. Ya puedes iniciar sesión.",
        contratista: "Bienvenido contratista. Ya puedes iniciar sesión.",
        admin: "Cuenta de administrador creada. Ya puedes iniciar sesión.",
      };

      Alert.alert(
        "¡Registro exitoso! ✓",
        mensajes[rol] ?? "Ya puedes iniciar sesión.",
        [{ text: "Ir al login", onPress: () => navigation.navigate("Login") }],
      );
    } catch (e: any) {
      Alert.alert("Error inesperado", e?.message ?? "Intenta de nuevo.");
    } finally {
      setCargando(false);
    }
  };

  const fotoDim = Math.round(width * 0.28);
  const fotoHeight = Math.round(fotoDim * 1.33);

  return (
    // KeyboardAvoidingView evita que el teclado tape los inputs
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.fondoinicial}>
        {/* Header verde fijo */}
        <View style={styles.containerfondo}>
          <Image
            style={styles.chicaimg}
            source={require("../Img/chica_logins.png")}
          />
          <Image
            style={styles.logoimg}
            source={require("../Img/logo_sena.png")}
          />
        </View>

        {/* Formulario con ScrollView — permite deslizar */}
        <ScrollView
          style={{ flex: 1, backgroundColor: "#fff", borderTopLeftRadius: 36 }}
          contentContainerStyle={{
            paddingHorizontal: width * 0.06,
            paddingTop: 28,
            paddingBottom: 60,
          }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.title}>Formulario de{"\n"}registro</Text>

          {/* Foto de perfil */}
          <TouchableOpacity
            onPress={seleccionarFoto}
            style={{
              alignSelf: "center",
              marginBottom: 6,
              width: fotoDim,
              height: fotoHeight,
              borderRadius: 10,
              backgroundColor: "#fff",
              justifyContent: "center",
              alignItems: "center",
              overflow: "hidden",
              borderWidth: 2,
              borderColor: "#2E7D32",
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.1,
              shadowRadius: 4,
              elevation: 3,
            }}
          >
            {fotoUri ? (
              <Image
                source={{ uri: fotoUri }}
                style={{ width: fotoDim, height: fotoHeight }}
                resizeMode="cover"
              />
            ) : (
              <View style={{ alignItems: "center", gap: 4 }}>
                <Text style={{ fontSize: 26 }}>📷</Text>
                <Text
                  style={{
                    color: "#2E7D32",
                    fontSize: 11,
                    fontWeight: "700",
                    textAlign: "center",
                  }}
                >
                  Foto de{"\n"}perfil
                </Text>
              </View>
            )}
          </TouchableOpacity>
          <Text
            style={{
              textAlign: "center",
              fontSize: 11,
              color: "#888",
              marginBottom: 16,
            }}
          >
            Se guardará con fondo blanco · Toca para seleccionar
          </Text>

          {/* Nombres */}
          <View style={styles.row}>
            <View style={styles.col}>
              <Text style={styles.inputLabel}>Primer nombre *</Text>
              <TextInput
                style={styles.input}
                placeholderTextColor="#8B9F8F"
                value={form.primerNombre}
                onChangeText={(v) => set("primerNombre", v)}
              />
            </View>
            <View style={styles.col}>
              <Text style={styles.inputLabel}>Segundo nombre</Text>
              <TextInput
                style={styles.input}
                placeholder="OPCIONAL"
                placeholderTextColor="#8B9F8F"
                value={form.segundoNombre}
                onChangeText={(v) => set("segundoNombre", v)}
              />
            </View>
          </View>

          {/* Apellidos */}
          <View style={styles.row}>
            <View style={styles.col}>
              <Text style={styles.inputLabel}>Primer apellido *</Text>
              <TextInput
                style={styles.input}
                placeholderTextColor="#8B9F8F"
                value={form.primerApellido}
                onChangeText={(v) => set("primerApellido", v)}
              />
            </View>
            <View style={styles.col}>
              <Text style={styles.inputLabel}>Segundo apellido</Text>
              <TextInput
                style={styles.input}
                placeholderTextColor="#8B9F8F"
                value={form.segundoApellido}
                onChangeText={(v) => set("segundoApellido", v)}
              />
            </View>
          </View>

          {/* CC + RH */}
          <View style={styles.row}>
            <View style={styles.col}>
              <Text style={styles.inputLabel}>N° identificación *</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                placeholderTextColor="#8B9F8F"
                value={form.cc}
                onChangeText={(v) => set("cc", v)}
              />
            </View>
            <View style={styles.colNarrow}>
              <Text style={styles.inputLabel}>RH *</Text>
              <TextInput
                style={styles.input}
                placeholder="O+"
                placeholderTextColor="#8B9F8F"
                autoCapitalize="characters"
                value={form.rh}
                onChangeText={(v) => set("rh", v)}
              />
            </View>
          </View>

          {/* Celular */}
          <Text style={styles.inputLabel}>Celular</Text>
          <TextInput
            style={[styles.input, { marginBottom: 12 }]}
            placeholder="+57 300 000 0000"
            placeholderTextColor="#8B9F8F"
            keyboardType="phone-pad"
            value={form.celular}
            onChangeText={(v) => set("celular", v)}
          />

          {/* Correo */}
          <Text style={styles.inputLabel}>Correo electrónico *</Text>
          <TextInput
            style={[styles.input, { marginBottom: 12 }]}
            placeholder="tu@correo.com"
            placeholderTextColor="#8B9F8F"
            keyboardType="email-address"
            autoCapitalize="none"
            value={form.correo}
            onChangeText={(v) => set("correo", v)}
          />

          {/* Contraseñas */}
          <View style={styles.row}>
            <View style={styles.col}>
              <Text style={styles.inputLabel}>Contraseña *</Text>
              <TextInput
                style={styles.input}
                secureTextEntry
                placeholder="Mín. 6 car."
                placeholderTextColor="#8B9F8F"
                value={form.contrasena}
                onChangeText={(v) => set("contrasena", v)}
              />
            </View>
            <View style={styles.col}>
              <Text style={styles.inputLabel}>Confirmar *</Text>
              <TextInput
                style={styles.input}
                secureTextEntry
                placeholderTextColor="#8B9F8F"
                value={form.confirmarContrasena}
                onChangeText={(v) => set("confirmarContrasena", v)}
              />
            </View>
          </View>

          {/* Centro + Ficha */}
          <View style={styles.row}>
            <View style={styles.colWide}>
              <Text style={styles.inputLabel}>Centro de formación *</Text>
              <TextInput
                style={styles.input}
                placeholderTextColor="#8B9F8F"
                value={form.centroFormacion}
                onChangeText={(v) => set("centroFormacion", v)}
              />
            </View>
            <View style={styles.colNarrow}>
              <Text style={styles.inputLabel}>Ficha</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                placeholder="N°"
                placeholderTextColor="#8B9F8F"
                value={form.codigoFicha}
                onChangeText={(v) => set("codigoFicha", v)}
              />
            </View>
          </View>

          {/* Palabra clave */}
          <Text style={styles.inputLabel}>Palabra clave</Text>
          <TextInput
            style={[styles.input, { marginBottom: 4 }]}
            placeholder="Solo para personal SENA"
            placeholderTextColor="#8B9F8F"
            value={form.palabraClave}
            onChangeText={(v) => set("palabraClave", v)}
          />
          <Text
            style={{
              fontSize: 11,
              color: "#888",
              marginBottom: 24,
              marginLeft: 4,
            }}
          >
            Aprendices: ingresa tu ficha. Personal SENA: ingresa tu palabra
            clave.
          </Text>

          <TouchableOpacity
            style={[styles.button, cargando && { opacity: 0.7 }]}
            onPress={handleRegistro}
            disabled={cargando}
          >
            {cargando ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>REGISTRARME</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
};

export default Registro;
