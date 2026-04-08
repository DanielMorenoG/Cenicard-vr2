import { Ionicons } from '@expo/vector-icons';
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Animated, Dimensions,
  Image, Modal, ScrollView, Text, TextInput,
  TouchableOpacity, View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import styles from '../css/Carnet';

const { width } = Dimensions.get('window');
const FOTO_W = Math.round(width * 0.42);
const FOTO_H = Math.round(FOTO_W * 1.35);

// Etiqueta legible del rol
const labelRol: Record<string, string> = {
  aprendiz:    'APRENDIZ',
  funcionario: 'FUNCIONARIO',
  contratista: 'CONTRATISTA',
  admin:       'ADMINISTRADOR',
};

const formatFecha = (iso: string | null): string => {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}-${m}-${y}`;
};

const Carnet = () => {
  const { usuario, recargarUsuario } = useAuth();
  const [volteado, setVolteado]               = useState(false);
  const [modalTrasero, setModalTrasero]       = useState(false);
  const [guardandoTrasero, setGuardandoTrasero] = useState(false);
  const [formTrasero, setFormTrasero] = useState({
    eps: '', condicion_medica: '',
    contacto_nombre: '', contacto_telefono: '',
    perfil_profesional: '',
  });
  const flipAnim = useRef(new Animated.Value(0)).current;

  if (!usuario) return null;

  const estadoBloqueado =
    usuario.estado_carne === 'bloqueado' ||
    usuario.estado_carne === 'prestamo'  ||
    usuario.estado_carne === 'vencido';

  const voltear = () => {
    if (estadoBloqueado) return;

    if (!volteado && !usuario.carnet_trasero_completado) {
      // Primera vez → pre-llenar con datos existentes
      setFormTrasero({
        eps:               usuario.eps ?? '',
        condicion_medica:  usuario.condicion_medica ?? '',
        contacto_nombre:   usuario.contacto_emergencia_nombre ?? '',
        contacto_telefono: usuario.contacto_emergencia_telefono ?? '',
        perfil_profesional:usuario.perfil_profesional ?? '',
      });
      setModalTrasero(true);
      return;
    }

    Animated.spring(flipAnim, {
      toValue: volteado ? 0 : 1,
      useNativeDriver: true,
    }).start();
    setVolteado(!volteado);
  };

  const guardarTrasero = async () => {
    setGuardandoTrasero(true);
    const { error } = await supabase
      .from('usuarios')
      .update({
        eps:                          formTrasero.eps.trim() || null,
        condicion_medica:             formTrasero.condicion_medica.trim() || null,
        contacto_emergencia_nombre:   formTrasero.contacto_nombre.trim() || null,
        contacto_emergencia_telefono: formTrasero.contacto_telefono.trim() || null,
        perfil_profesional:           formTrasero.perfil_profesional.trim() || null,
        carnet_trasero_completado:    true,
      })
      .eq('id', usuario.id);

    setGuardandoTrasero(false);

    if (error) {
      Alert.alert('Error', 'No se pudo guardar la información. Intenta de nuevo.');
      return;
    }

    await recargarUsuario();
    setModalTrasero(false);
    Animated.spring(flipAnim, { toValue: 1, useNativeDriver: true }).start();
    setVolteado(true);
  };

  const rotFrente = flipAnim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  const rotAtras  = flipAnim.interpolate({ inputRange: [0, 1], outputRange: ['180deg', '360deg'] });

  // Nombre completo
  const nombreCompleto = [
    usuario.primer_nombre,
    usuario.segundo_nombre,
    usuario.primer_apellido,
    usuario.segundo_apellido,
  ].filter(Boolean).join(' ');

  // Datos de ficha (vendrán del join)
  const fichaData = (usuario as any).fichas;
  const codigoFicha   = fichaData?.codigo_ficha ?? '—';
  const centroMostrar = usuario.centro_formacion ?? fichaData?.centro_formacion ?? '—';
  const regionalMostrar = usuario.regional ?? fichaData?.regional ?? '—';

  // ── FRENTE: sección de estado bloqueado ──────────────────────────────────
  const renderBloqueado = () => {
    const esVencido  = usuario.estado_carne === 'vencido';
    const esPrestamo = usuario.estado_carne === 'prestamo';
    return (
      <View style={styles.bloqueadoWrapper}>
        <View style={styles.fotoRow}>
          <Image source={require('../Img/logo_verde.png')} style={styles.logoCarnet} />
          <View style={[styles.fotoPlaceholder, { width: FOTO_W, height: FOTO_H }]}>
            {usuario.foto_url
              ? <Image source={{ uri: usuario.foto_url }} style={{ width: FOTO_W, height: FOTO_H }} />
              : <Text style={styles.fotoText}>FOTOGRAFÍA</Text>
            }
          </View>
        </View>
        <View style={styles.alertaBox}>
          <View style={styles.alertaIconWrapper}>
            <Ionicons name="warning" size={36} color="#E53935" />
          </View>
          <Text style={styles.alertaTitulo}>
            Tu Carné se{'\n'}encuentra{'\n'}
            {esVencido ? 'vencido' : 'bloqueado'}
          </Text>
          <View style={esVencido ? styles.estadoBadgeVencido : styles.estadoBadgePrestamo}>
            <Text style={styles.estadoBadgeText}>
              {esVencido ? 'Carné vencido' : esPrestamo ? 'En préstamo' : 'Bloqueado'}
            </Text>
          </View>
          <Text style={styles.alertaDesc}>
            {esVencido
              ? 'Tu carné ha expirado. Comunícate con el área administrativa para renovarlo.'
              : 'Si es un error, comunícate con el departamento administrativo.'}
          </Text>
        </View>
      </View>
    );
  };

  // ── FRENTE: carné activo ──────────────────────────────────────────────────
  const renderFrente = () => (
    <View style={{ flex: 1 }}>
      {/* Header: logo + foto */}
      <View style={styles.fotoRow}>
        <View>
          <Image source={require('../Img/logo_verde.png')} style={styles.logoCarnet} />
          {/* Fecha de vigencia arriba del logo */}
          {usuario.fecha_vencimiento_carne && (
            <View style={[styles.fechaVigencia, { position: 'relative', marginTop: 6, alignSelf: 'flex-start' }]}>
              <Text style={styles.fechaVigenciaText}>
                {formatFecha(usuario.fecha_vencimiento_carne)}
              </Text>
            </View>
          )}
        </View>
        <View style={[styles.fotoPlaceholder, { width: FOTO_W, height: FOTO_H }]}>
          {usuario.foto_url
            ? <Image source={{ uri: usuario.foto_url }}
                style={{ width: FOTO_W, height: FOTO_H }} resizeMode="cover" />
            : <Text style={styles.fotoText}>FOTOGRAFÍA</Text>
          }
        </View>
      </View>

      {/* Rol */}
      <Text style={styles.rolLabel}>{labelRol[usuario.rol] ?? usuario.rol.toUpperCase()}</Text>

      {/* Línea verde */}
      <View style={styles.separador} />

      {/* Nombre */}
      <Text style={styles.nombreCompleto}>{nombreCompleto}</Text>

      {/* CC y RH */}
      <Text style={styles.campo}>CC {usuario.numero_cc}</Text>
      <Text style={styles.campo}>RH:  {usuario.rh ?? '—'}</Text>

      {/* Fecha de vencimiento con badge */}
      <View style={styles.fechaRow}>
        <Text style={styles.campo}>Fecha de{'\n'}vencimiento</Text>
        <View style={styles.fechaBadge}>
          <Text style={styles.fechaBadgeText}>
            {formatFecha(usuario.fecha_vencimiento_carne)}
          </Text>
        </View>
      </View>

      {/* Línea inferior */}
      <View style={styles.separadorDelgado} />

      {/* Regional y Centro */}
      <Text style={styles.regional}>{regionalMostrar}</Text>
      <Text style={styles.centro}>{centroMostrar}</Text>
    </View>
  );

  // ── REVERSO ───────────────────────────────────────────────────────────────
  const renderReverso = () => (
    <View style={{ flex: 1 }}>
      <Text style={styles.infoTitle}>Información del{'\n'}usuario</Text>
      {[
        { icon: 'people-outline',         label: 'FICHA',                  valor: codigoFicha },
        { icon: 'add-circle-outline',     label: 'EPS',                    valor: usuario.eps ?? '—' },
        { icon: 'phone-portrait-outline', label: 'CELULAR',                valor: usuario.celular ?? '—' },
        { icon: 'heart-outline',          label: 'CONDICIÓN MÉDICA',       valor: usuario.condicion_medica ?? '—' },
        {
          icon: 'people-circle-outline',
          label: 'CONTACTO DE EMERGENCIA',
          valor: usuario.contacto_emergencia_nombre
            ? `${usuario.contacto_emergencia_nombre}\n${usuario.contacto_emergencia_telefono ?? ''}`
            : '—',
        },
        { icon: 'settings-outline', label: 'PERFIL PROFESIONAL', valor: usuario.perfil_profesional ?? '—' },
      ].map(item => (
        <View key={item.label} style={styles.infoRow}>
          <View style={styles.infoIconWrapper}>
            <Ionicons name={item.icon as any} size={20} color="#2E7D32" />
          </View>
          <View style={styles.infoTextos}>
            <Text style={styles.infoLabel}>{item.label}</Text>
            <Text style={styles.infoValor}>{item.valor}</Text>
          </View>
        </View>
      ))}
    </View>
  );

  return (
    <View style={styles.fondoinicial}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>

        <TouchableOpacity onPress={voltear} activeOpacity={estadoBloqueado ? 1 : 0.95}
          style={styles.flipWrapper}>

          {/* ── FRENTE ─────────────────────────────────────── */}
          <Animated.View style={[
            styles.carnetCard,
            { transform: [{ rotateY: rotFrente }], backfaceVisibility: 'hidden' },
            estadoBloqueado && styles.carnetBloqueado,
          ]}>
            {estadoBloqueado ? renderBloqueado() : renderFrente()}
          </Animated.View>

          {/* ── REVERSO ────────────────────────────────────── */}
          <Animated.View style={[
            styles.carnetCard, styles.carnetAtras,
            { transform: [{ rotateY: rotAtras }], backfaceVisibility: 'hidden' },
          ]}>
            {renderReverso()}
          </Animated.View>
        </TouchableOpacity>

        {!estadoBloqueado && (
          <Text style={{ textAlign: 'center', color: '#888', fontSize: 12, marginTop: 10 }}>
            {volteado ? 'Toca para ver el frente' : 'Toca el carné para ver el reverso'}
          </Text>
        )}
      </ScrollView>

      {/* ── Modal: llenar datos del reverso (primera vez) ───────────────────── */}
      <Modal visible={modalTrasero} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end' }}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Reverso del carné</Text>
              <Text style={styles.modalSubtitle}>
                Es tu primera vez volteando el carné. Completa esta información.
              </Text>
              {[
                { label: 'EPS',                   campo: 'eps',               placeholder: 'Ej: Compensar EPS' },
                { label: 'Condición médica',       campo: 'condicion_medica',  placeholder: 'Ej: Ninguna' },
                { label: 'Contacto de emergencia', campo: 'contacto_nombre',   placeholder: 'Nombre y parentesco' },
                { label: 'Teléfono emergencia',    campo: 'contacto_telefono', placeholder: '+57 300 000 0000' },
                { label: 'Perfil profesional',     campo: 'perfil_profesional',placeholder: 'Breve descripción de tus habilidades' },
              ].map(f => (
                <View key={f.campo} style={{ marginBottom: 8 }}>
                  <Text style={{ fontSize: 13, color: '#333', marginBottom: 4 }}>{f.label}</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder={f.placeholder}
                    placeholderTextColor="#8B9F8F"
                    value={(formTrasero as any)[f.campo]}
                    onChangeText={v => setFormTrasero(prev => ({ ...prev, [f.campo]: v }))}
                    multiline={f.campo === 'perfil_profesional'}
                  />
                </View>
              ))}
              <TouchableOpacity
                style={[styles.modalBtn, guardandoTrasero && { opacity: 0.7 }]}
                onPress={guardarTrasero} disabled={guardandoTrasero}>
                {guardandoTrasero
                  ? <ActivityIndicator color="#fff" />
                  : <Text style={styles.modalBtnText}>GUARDAR Y VER REVERSO</Text>
                }
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setModalTrasero(false)}>
                <Text style={styles.modalCancelar}>Cancelar</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
};

export default Carnet;
