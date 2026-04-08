import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, Image, RefreshControl,
  ScrollView, Text, TouchableOpacity, View,
} from 'react-native';
import { supabase } from '../lib/supabase';
import styles from '../css/Inicio';

type Noticia = {
  id: number;
  titulo: string;
  descripcion: string;
  imagen_url: string | null;
  created_at: string;
};

const tiempoRelativo = (fecha: string) => {
  const diff = Date.now() - new Date(fecha).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `Hace ${mins} min`;
  const horas = Math.floor(mins / 60);
  if (horas < 24) return `Hace ${horas} hora${horas > 1 ? 's' : ''}`;
  const dias = Math.floor(horas / 24);
  return `Hace ${dias} día${dias > 1 ? 's' : ''}`;
};

const Inicio = () => {
  const [noticias, setNoticias] = useState<Noticia[]>([]);
  const [cargando, setCargando] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const cargarNoticias = async () => {
    const { data } = await supabase
      .from('noticias')
      .select('id, titulo, descripcion, imagen_url, created_at')
      .eq('publicado', true)
      .order('created_at', { ascending: false });
    setNoticias(data ?? []);
    setCargando(false);
    setRefreshing(false);
  };

  useEffect(() => {
    cargarNoticias();

    // Realtime: actualiza automáticamente cuando se publican noticias
    const channel = supabase
      .channel('noticias-realtime')
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'noticias' },
        () => cargarNoticias()
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);

  const onRefresh = () => { setRefreshing(true); cargarNoticias(); };

  if (cargando) {
    return (
      <View style={[styles.fondoinicial, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color="#2E7D32" />
      </View>
    );
  }

  const destacada = noticias[0] ?? null;
  const resto = noticias.slice(1);

  return (
    <View style={styles.fondoinicial}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#2E7D32" />}
      >
        <Text style={styles.sectionTitle}>Noticias Recientes</Text>

        {noticias.length === 0 && (
          <View style={{ alignItems: 'center', marginTop: 60 }}>
            <Ionicons name="newspaper-outline" size={48} color="#CCC" />
            <Text style={{ color: '#CCC', marginTop: 12, fontSize: 14 }}>
              No hay noticias publicadas aún.
            </Text>
          </View>
        )}

        {/* Noticia destacada */}
        {destacada && (
          <View style={styles.cardDestacada}>
            <View style={styles.cardDestacadaImgWrapper}>
              {destacada.imagen_url
                ? <Image source={{ uri: destacada.imagen_url }} style={styles.cardDestacadaImg} resizeMode="cover" />
                : <Image source={require('../Img/logo_sena.png')} style={styles.cardDestacadaImg} resizeMode="contain" />
              }
              <View style={styles.badgeCategoria}>
                <Text style={styles.badgeCategoriaText}>DESTACADA</Text>
              </View>
            </View>
            <View style={styles.cardDestacadaBody}>
              <Text style={styles.cardDestacadaTitulo}>{destacada.titulo}</Text>
              <Text style={styles.cardDestacadaDesc}>{destacada.descripcion}</Text>
              <View style={styles.cardDestacadaFooter}>
                <View style={styles.tiempoRow}>
                  <Ionicons name="time-outline" size={13} color="#888" />
                  <Text style={styles.tiempoText}>{tiempoRelativo(destacada.created_at)}</Text>
                </View>
              </View>
            </View>
          </View>
        )}

        {/* Noticias secundarias */}
        {resto.map((n) => (
          <View key={n.id} style={styles.cardSmall}>
            {n.imagen_url
              ? <Image source={{ uri: n.imagen_url }} style={styles.cardSmallImg} resizeMode="cover" />
              : <Image source={require('../Img/logo_sena.png')} style={styles.cardSmallImg} resizeMode="contain" />
            }
            <View style={styles.cardSmallBody}>
              <Text style={styles.cardSmallTitulo}>{n.titulo}</Text>
              <Text style={styles.cardSmallDesc} numberOfLines={2}>{n.descripcion}</Text>
              <View style={styles.cardSmallFooter}>
                <Text style={styles.cardSmallCategoria}>Noticias SENA</Text>
                <View style={styles.tiempoRow}>
                  <Ionicons name="time-outline" size={12} color="#888" />
                  <Text style={styles.tiempoText}>{tiempoRelativo(n.created_at)}</Text>
                </View>
              </View>
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
};

export default Inicio;
