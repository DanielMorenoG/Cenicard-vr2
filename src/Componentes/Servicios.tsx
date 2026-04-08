import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, Image, Modal,
  ScrollView, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import styles from '../css/Servicios';

type Categoria = { id: number; nombre: string; icono: string | null };
type Equipo    = { id: number; numero: number; estado: string; categoria_id: number; imagen_url: string | null };
type Prestamo  = {
  id: number; estado: string; fecha_solicitud: string;
  equipos: { numero: number; categorias_equipos: { nombre: string } } | null;
};

const estadoColor: Record<string, string> = {
  disponible:    '#2E7D32',
  no_disponible: '#C62828',
  ocupado:       '#F57F17',
};
const estadoLabel: Record<string, string> = {
  disponible:    'Disponible',
  no_disponible: 'No disponible',
  ocupado:       'Ocupado',
};

const imgFallback = require('../Img/computador.png');
const imgTablet   = require('../Img/tablet_dibujo.png');

const Servicios = () => {
  const { usuario } = useAuth();

  const [categorias,      setCategorias]      = useState<Categoria[]>([]);
  const [catActiva,       setCatActiva]        = useState<number | null>(null);
  const [equipos,         setEquipos]          = useState<Equipo[]>([]);
  const [misPrestamos,    setMisPrestamos]     = useState<Prestamo[]>([]);
  const [cargandoEq,      setCargandoEq]       = useState(false);
  const [modalPrestamos,  setModalPrestamos]   = useState(false);
  const [modalSolicitar,  setModalSolicitar]   = useState<Equipo | null>(null);
  const [observaciones,   setObservaciones]    = useState('');
  const [enviando,        setEnviando]         = useState(false);

  // ── Cargar categorías ──────────────────────────────────────────────────────
  useEffect(() => {
    supabase
      .from('categorias_equipos')
      .select('id, nombre, icono')
      .eq('activa', true)
      .then(({ data }) => {
        const cats = data ?? [];
        setCategorias(cats);
        if (cats.length > 0) setCatActiva(cats[0].id);
      });
  }, []);

  // ── Cargar y suscribir equipos en tiempo real ──────────────────────────────
  const cargarEquipos = useCallback(async (categoriaId: number) => {
    setCargandoEq(true);
    const { data } = await supabase
      .from('equipos')
      .select('id, numero, estado, categoria_id, imagen_url')
      .eq('categoria_id', categoriaId)
      .eq('activo', true)
      .order('numero', { ascending: true });
    setEquipos(data ?? []);
    setCargandoEq(false);
  }, []);

  useEffect(() => {
    if (!catActiva) return;
    cargarEquipos(catActiva);

    // Realtime: actualiza el estado de equipos cuando cambia desde la web
    const channel = supabase
      .channel('equipos-cat-' + catActiva)
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'equipos' },
        (payload) => {
          // Actualizar solo el equipo que cambió
          setEquipos(prev =>
            prev.map(eq =>
              eq.id === payload.new.id
                ? { ...eq, estado: payload.new.estado }
                : eq
            )
          );
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [catActiva, cargarEquipos]);

  // ── Mis préstamos activos ──────────────────────────────────────────────────
  const cargarMisPrestamos = async () => {
    if (!usuario) return;
    const { data } = await supabase
      .from('prestamos')
      .select('id, estado, fecha_solicitud, equipos(numero, categorias_equipos(nombre))')
      .eq('usuario_id', usuario.id)
      .in('estado', ['pendiente', 'aceptado'])
      .order('fecha_solicitud', { ascending: false });
    setMisPrestamos((data as any) ?? []);
  };

  // ── Solicitar préstamo ─────────────────────────────────────────────────────
  const handleSolicitar = async () => {
    if (!usuario || !modalSolicitar) return;

    // Verificar si ya tiene préstamo activo de este equipo
    const { count } = await supabase
      .from('prestamos')
      .select('id', { count: 'exact', head: true })
      .eq('usuario_id', usuario.id)
      .eq('equipo_id', modalSolicitar.id)
      .in('estado', ['pendiente', 'aceptado']);

    if ((count ?? 0) > 0) {
      Alert.alert('Solicitud duplicada', 'Ya tienes una solicitud activa o pendiente de este equipo.');
      return;
    }

    setEnviando(true);
    const { error } = await supabase.from('prestamos').insert({
      usuario_id:    usuario.id,
      equipo_id:     modalSolicitar.id,
      estado:        'pendiente',
      observaciones: observaciones.trim() || null,
    });
    setEnviando(false);

    if (error) {
      Alert.alert('Error', 'No se pudo enviar la solicitud. Intenta de nuevo.');
    } else {
      setModalSolicitar(null);
      setObservaciones('');
      Alert.alert(
        'Solicitud enviada ✓',
        'Tu solicitud fue enviada. Recibirás una notificación cuando sea procesada por un funcionario.'
      );
    }
  };

  const catActivaObj = categorias.find(c => c.id === catActiva);
  const esTablet     = catActivaObj?.nombre?.toLowerCase().includes('tablet');

  return (
    <View style={styles.fondoinicial}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1, marginRight: 12 }}>
            <Text style={styles.pageTitle}>Servicios</Text>
            <Text style={styles.pageSubtitle}>Gestión de recursos y préstamos institucionales</Text>
          </View>
        </View>

        {/* Categorías */}
        <View style={styles.categoriasRow}>
          {categorias.map(cat => (
            <TouchableOpacity
              key={cat.id}
              style={styles.categoriaItem}
              onPress={() => setCatActiva(cat.id)}
            >
              <View style={[
                styles.categoriaImgWrapper,
                catActiva === cat.id && styles.categoriaImgWrapperActive,
              ]}>
                <Ionicons
                  name={(cat.icono as any) ?? 'cube-outline'}
                  size={34}
                  color={catActiva === cat.id ? '#2E7D32' : '#888'}
                />
              </View>
              <Text style={[
                styles.categoriaLabel,
                catActiva === cat.id && styles.categoriaLabelActive,
              ]}>
                {cat.nombre}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Ver mis préstamos */}
        <TouchableOpacity
          style={styles.btnPrestamos}
          onPress={() => { cargarMisPrestamos(); setModalPrestamos(true); }}
        >
          <Text style={styles.btnPrestamosText}>Ver mis préstamos</Text>
        </TouchableOpacity>

        {/* Grid de equipos */}
        {cargandoEq ? (
          <ActivityIndicator color="#2E7D32" style={{ marginTop: 30 }} />
        ) : (
          <View style={styles.grid}>
            {equipos.length === 0 && (
              <Text style={{ color: '#999', textAlign: 'center', width: '100%', marginTop: 20 }}>
                No hay equipos registrados en esta categoría.
              </Text>
            )}
            {equipos.map(eq => (
              <View key={eq.id} style={styles.equipoCard}>
                <View style={[styles.estadoBadge, { backgroundColor: estadoColor[eq.estado] ?? '#888' }]}>
                  <Text style={styles.estadoText}>{estadoLabel[eq.estado] ?? eq.estado}</Text>
                </View>
                <Image
                  source={eq.imagen_url ? { uri: eq.imagen_url } : (esTablet ? imgTablet : imgFallback)}
                  style={styles.equipoImgPlaceholder}
                  resizeMode="contain"
                />
                <Text style={styles.equipoNumero}>#{eq.numero}</Text>
                <TouchableOpacity
                  style={[
                    styles.btnSolicitar,
                    eq.estado !== 'disponible' && { opacity: 0.4 },
                  ]}
                  onPress={() => eq.estado === 'disponible' && setModalSolicitar(eq)}
                  disabled={eq.estado !== 'disponible'}
                >
                  <Text style={styles.btnSolicitarText}>
                    {eq.estado === 'disponible' ? 'Solicitar' : 'No disponible'}
                  </Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* ── Modal: solicitar préstamo ───────────────────────────────────────── */}
      <Modal visible={!!modalSolicitar} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Solicitar préstamo</Text>
            <Text style={styles.modalSubtitle}>
              Equipo N° {modalSolicitar?.numero} — {catActivaObj?.nombre}
            </Text>
            <Text style={{ fontSize: 13, color: '#333', marginBottom: 6 }}>
              Observaciones (opcional)
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Ej: necesito para exposición del martes"
              placeholderTextColor="#8B9F8F"
              value={observaciones}
              onChangeText={setObservaciones}
              multiline
            />
            <TouchableOpacity
              style={[styles.modalBtn, enviando && { opacity: 0.7 }]}
              onPress={handleSolicitar}
              disabled={enviando}
            >
              {enviando
                ? <ActivityIndicator color="#fff" />
                : <Text style={styles.modalBtnText}>ENVIAR SOLICITUD</Text>
              }
            </TouchableOpacity>
            <TouchableOpacity onPress={() => { setModalSolicitar(null); setObservaciones(''); }}>
              <Text style={styles.modalCancelar}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── Modal: mis préstamos ────────────────────────────────────────────── */}
      <Modal visible={modalPrestamos} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Mis préstamos activos</Text>
            {misPrestamos.length === 0 ? (
              <View style={styles.prestamosEmpty}>
                <Ionicons name="checkmark-circle-outline" size={36} color="#C8E6C9" />
                <Text style={[styles.prestamosEmptyText, { marginTop: 8 }]}>
                  No tienes préstamos activos
                </Text>
              </View>
            ) : (
              misPrestamos.map(p => (
                <View key={p.id} style={{
                  backgroundColor: '#F5F5F5', borderRadius: 12,
                  padding: 12, marginBottom: 10,
                }}>
                  <Text style={{ fontWeight: '700', color: '#1A1A1A', fontSize: 14 }}>
                    Equipo N° {(p as any).equipos?.numero ?? '—'}
                    {'  '}
                    <Text style={{ fontWeight: '400', color: '#666' }}>
                      {(p as any).equipos?.categorias_equipos?.nombre ?? ''}
                    </Text>
                  </Text>
                  <View style={{
                    alignSelf: 'flex-start', marginTop: 6,
                    backgroundColor: p.estado === 'aceptado' ? '#2E7D32' : '#F57F17',
                    borderRadius: 8, paddingHorizontal: 10, paddingVertical: 3,
                  }}>
                    <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>
                      {p.estado === 'aceptado' ? '✓ Aceptado' : '⏳ Pendiente de aprobación'}
                    </Text>
                  </View>
                </View>
              ))
            )}
            <TouchableOpacity onPress={() => setModalPrestamos(false)}>
              <Text style={styles.modalCancelar}>Cerrar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

export default Servicios;
