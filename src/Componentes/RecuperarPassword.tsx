import React, { useState } from 'react';
import {
  ActivityIndicator, Alert, Image,
  Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { supabase } from '../lib/supabase';
import styles from '../css/RecuperarPassword';

const RecuperarPassword = ({ navigation }: any) => {
  const [correo, setCorreo] = useState('');
  const [cargando, setCargando] = useState(false);

  const handleRecuperar = async () => {
    if (!correo.trim()) {
      Alert.alert('Campo requerido', 'Ingresa tu correo electrónico.');
      return;
    }

    setCargando(true);
    try {
      // Verificar que el correo exista en la base de datos
      const { data, error } = await supabase
        .from('usuarios')
        .select('correo')
        .eq('correo', correo.trim().toLowerCase())
        .single();

      if (error || !data) {
        Alert.alert('Correo no encontrado', 'No existe una cuenta con ese correo.');
        return;
      }

      // Enviar email de recuperación
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        correo.trim().toLowerCase(),
        { redirectTo: 'cenicard://reset-password' }
      );

      if (resetError) {
        Alert.alert('Error', 'No se pudo enviar el correo. Intenta de nuevo.');
        return;
      }

      Alert.alert(
        '¡Correo enviado!',
        `Revisa tu bandeja de entrada en ${correo.trim()}. Te enviamos un enlace para restablecer tu contraseña.`,
        [{ text: 'Volver al login', onPress: () => navigation.navigate('Login') }]
      );
    } catch {
      Alert.alert('Error', 'Ocurrió un error inesperado.');
    } finally {
      setCargando(false);
    }
  };

  return (
    <View style={styles.fondoinicial}>
      <View style={styles.containerfondo}>
        <Image style={styles.chicaimg} source={require('../Img/chica_logins.png')} />
        <Image style={styles.logoimg} source={require('../Img/logo_sena.png')} />
      </View>
      <View style={styles.LoginContainer}>
        <Text style={styles.title}>Recuperar{'\n'}contraseña</Text>
        <Text style={styles.subtitle}>
          No te preocupes,{'\n'}¡eso le pasa hasta a los mejores!
        </Text>
        <Text style={styles.subtitle2}>
          Ingresa tu correo electrónico para{'\n'}restablecer tu contraseña.
        </Text>
        <Text style={styles.inputLabel}>Correo electrónico</Text>
        <TextInput
          style={styles.input}
          placeholder="Ingresa tu correo electrónico"
          placeholderTextColor="#8B9F8F"
          keyboardType="email-address"
          autoCapitalize="none"
          value={correo}
          onChangeText={setCorreo}
          editable={!cargando}
        />
        <TouchableOpacity
          style={[styles.button, cargando && { opacity: 0.7 }]}
          onPress={handleRecuperar}
          disabled={cargando}
        >
          {cargando
            ? <ActivityIndicator color="#fff" />
            : <Text style={styles.buttonText}>ENVIAR</Text>
          }
        </TouchableOpacity>
      </View>
    </View>
  );
};

export default RecuperarPassword;
