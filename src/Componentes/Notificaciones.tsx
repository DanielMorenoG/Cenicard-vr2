import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, ScrollView, Text,
  TouchableOpacity, View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import styles from '../css/Notificaciones';

type Notificacion = {
  id: number;
  tipo: string;
  titulo: string;
  descripcion: string | null;
  leida: boolean;
  icono: string | null;
  created_at: string;
};

const tiempoRelativo = (fecha: string) => {
  const diff = Date.now() - new Date(fecha).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins} min`;
  const horas = Math.floor(mins / 60);
  if (horas < 24) return `${horas}h`;
  const dias = Math.floor(horas / 24);
  return `${dias}d`;
};

const iconoDefault = (tipo: string): any => {
  const map: Record<string, string> = {
    prestamo_aceptado:  'checkmark-circle-outline',
    prestamo_rechazado: 'close-circle-outline',
    carne_bloqueado:    'warning-outline',
    carne_activado:     'shield-checkmark-outline',
    perfil_actualizado: 'checkmark-circle-outline',
    mensaje_nuevo:      'chatbubble-outline',
    registro_exitoso:   'person-add-outline',
    carne_por_vencer:   'time-outline',
  };
  return (map[tipo] ?? 'notifications-outline') as any;
};

const Notificaciones = () => {
  const { usuario } = useAuth();
  const [notifs, setNotifs]     = useState<Notificacion[]>([]);
  const [cargando, setCargando] = useState(true);

  const cargarNotifs = async () => {
    if (!usuario) return;
    const { data } = await supabase
      .from('notificaciones')
      .select('*')
      .eq('usuario_id', usuario.id)
      .order('created_at', { ascending: false })
      .limit(50);
    setNotifs(data ?? []);
    setCargando(false);
  };

  const marcarLeida = async (id: number) => {
    await supabase.from('notificaciones').update({ leida: true }).eq('id', id);
    setNotifs(prev => prev.map(n => n.id === id ? { ...n, leida: true } : n));
  };

  const marcarTodasLeidas = async () => {
    if (!usuario) return;
    await supabase.from('notificaciones')
      .update({ leida: true })
      .eq('usuario_id', usuario.id)
      .eq('leida', false);
    setNotifs(prev => prev.map(n => ({ ...n, leida: true })));
  };

  useEffect(() => {
    cargarNotifs();

    // Realtime: nuevas notificaciones llegan en vivo
    if (!usuario) return;
    const channel = supabase
      .channel('notifs-' + usuario.id)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notificaciones', filter: `usuario_id=eq.${usuario.id}` },
        payload => setNotifs(prev => [payload.new as Notificacion, ...prev])
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [usuario?.id]);

  const noLeidas = notifs.filter(n => !n.leida);
  const leidas   = notifs.filter(n => n.leida);

  if (cargando) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F4F4F4' }}>
        <ActivityIndicator color="#2E7D32" size="large" />
      </View>
    );
  }

  const renderNotif = (n: Notificacion) => (
    <TouchableOpacity
      key={n.id}
      style={[styles.card, !n.leida && { borderLeftWidth: 3, borderLeftColor: '#2E7D32' }]}
      onPress={() => !n.leida && marcarLeida(n.id)}
      activeOpacity={0.8}
    >
      <View style={styles.iconWrapper}>
        <Ionicons
          name={n.icono as any ?? iconoDefault(n.tipo)}
          size={22}
          color="#2E7D32"
        />
      </View>
      <View style={styles.cardBody}>
        <View style={styles.cardHeader}>
          <Text style={[styles.cardTitulo, !n.leida && { fontWeight: '800' }]}>{n.titulo}</Text>
          <Text style={styles.cardHora}>{tiempoRelativo(n.created_at)}</Text>
        </View>
        {n.descripcion && <Text style={styles.cardDesc}>{n.descripcion}</Text>}
      </View>
    </TouchableOpacity>
  );

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <Text style={styles.pageTitle}>Notificaciones</Text>
        {noLeidas.length > 0 && (
          <TouchableOpacity onPress={marcarTodasLeidas}>
            <Text style={{ color: '#2E7D32', fontSize: 13, fontWeight: '600' }}>
              Marcar todas leídas
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {notifs.length === 0 && (
        <View style={styles.emptyRow}>
          <Ionicons name="notifications-off-outline" size={40} color="#CCC" />
          <Text style={styles.emptyText}>No tienes notificaciones</Text>
        </View>
      )}

      {noLeidas.length > 0 && (
        <>
          <Text style={styles.seccionLabel}>NUEVAS ({noLeidas.length})</Text>
          {noLeidas.map(renderNotif)}
        </>
      )}

      {leidas.length > 0 && (
        <>
          <Text style={[styles.seccionLabel, { marginTop: 16 }]}>ANTERIORES</Text>
          {leidas.map(renderNotif)}
        </>
      )}
    </ScrollView>
  );
};

export default Notificaciones;
