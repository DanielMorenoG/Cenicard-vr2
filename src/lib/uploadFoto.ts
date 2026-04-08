import * as ImageManipulator from "expo-image-manipulator";
import { supabase } from "./supabase";

const FOTO_WIDTH = 600;
const FOTO_HEIGHT = 800;

/**
 * Redimensiona la imagen a 600x800, la convierte a JPEG con fondo blanco
 * y la sube al bucket fotos-perfil.
 *
 * El truco del fondo blanco: primero se renderiza sobre un canvas blanco
 * usando flip+flip (no-op) + resize para forzar que ImageManipulator
 * aplaste la transparencia. Al guardar como JPEG el alpha desaparece → blanco.
 */
export const uploadFoto = async (
  uri: string,
  userId: string,
): Promise<string | null> => {
  try {
    // 1. Procesar: redimensionar exactamente a proporción del carné
    //    SaveFormat.JPEG convierte transparencia a blanco automáticamente
    const procesada = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: FOTO_WIDTH, height: FOTO_HEIGHT } }],
      {
        compress: 0.88,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: false,
      },
    );

    const path = `${userId}/perfil.jpg`;

    // 2. Leer como blob y subir (funciona en Expo Go)
    const response = await fetch(procesada.uri);
    const blob = await response.blob();

    const { error } = await supabase.storage
      .from("fotos-perfil")
      .upload(path, blob, { contentType: "image/jpeg", upsert: true });

    if (error) {
      console.error("uploadFoto storage error:", error.message);
      return null;
    }

    // 3. URL pública con cache-buster para forzar recarga en el carné
    const { data } = supabase.storage.from("fotos-perfil").getPublicUrl(path);
    return data.publicUrl ? `${data.publicUrl}?t=${Date.now()}` : null;
  } catch (e) {
    console.error("uploadFoto excepción:", e);
    return null;
  }
};
