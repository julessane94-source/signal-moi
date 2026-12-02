import React from 'react'
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { COLORS } from '../config/env'

function getReporter(item = {}) {
  return item.reporter || item.user || item.victime || item.author || {}
}

function getPhone(item) {
  const reporter = getReporter(item)
  return reporter?.telephone || reporter?.phone || item?.telephone || item?.phone || item?.user_telephone || item?.userTelephone
}

function getEmail(item) {
  const reporter = getReporter(item)
  return reporter?.email || item?.email || item?.user_email || item?.userEmail
}

function phoneLink(phone) {
  return String(phone || '').trim().replace(/[^\d+]/g, '')
}

async function openExternal(url, unavailableMessage) {
  try {
    if (/^https:\/\//i.test(url)) {
      await Linking.openURL(url)
      return
    }
    const supported = await Linking.canOpenURL(url)
    if (!supported) {
      Alert.alert('Action indisponible', unavailableMessage)
      return
    }
    await Linking.openURL(url)
  } catch (error) {
    Alert.alert('Action impossible', unavailableMessage)
  }
}

function getCoordinates(item = {}) {
  const latValue = item.latitude ?? item.lat ?? item.coordinates?.lat ?? item.coords?.latitude
  const lngValue = item.longitude ?? item.lng ?? item.coordinates?.lng ?? item.coords?.longitude
  const lat = latValue === null || latValue === undefined || latValue === '' ? NaN : Number(latValue)
  const lng = lngValue === null || lngValue === undefined || lngValue === '' ? NaN : Number(lngValue)
  return { lat, lng, valid: Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 }
}

export function openVictimMap(item) {
  const { lat, lng, valid } = getCoordinates(item)
  if (valid) {
    openExternal(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`, 'Impossible d ouvrir la carte sur ce telephone.')
    return
  }
  const place = item.localisation || item.adresse || item.location || item.address
  if (typeof place === 'string' && place.trim()) {
    openExternal(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.trim())}`, 'Impossible d ouvrir la carte sur ce telephone.')
    return
  }
  Alert.alert('Position indisponible', 'Aucune coordonnée GPS ni adresse exploitable n’est disponible pour ce dossier.')
}

export default function VictimActions({ item, compact = false }) {
  const phone = getPhone(item)
  const email = getEmail(item)
  const callPhone = phoneLink(phone)
  const cleanPhone = callPhone.replace(/^\+/, '')

  return (
    <View style={[styles.row, compact && styles.compactRow]}>
      <Action icon="call" label="Appeler" disabled={!callPhone} missing="Aucun telephone pour cette victime." onPress={() => openExternal(`tel:${callPhone}`, 'Aucune application telephone ne peut lancer cet appel.')} />
      <Action icon="chatbubble" label="SMS" disabled={!callPhone} missing="Aucun telephone pour envoyer un SMS." onPress={() => openExternal(`sms:${callPhone}`, 'Aucune application SMS ne peut ouvrir ce message.')} />
      <Action icon="logo-whatsapp" label="WhatsApp" disabled={!cleanPhone} missing="Aucun numero WhatsApp disponible." onPress={() => openExternal(`https://wa.me/${cleanPhone}`, 'WhatsApp est indisponible sur ce telephone.')} />
      <Action icon="mail" label="Email" disabled={!email} missing="Aucun email pour cette victime." onPress={() => openExternal(`mailto:${email}`, 'Aucune application email ne peut ouvrir ce message.')} />
      <Action icon="navigate" label="Localiser" onPress={() => openVictimMap(item)} primary />
    </View>
  )
}

function Action({ icon, label, onPress, disabled, primary, missing }) {
  function handlePress() {
    if (disabled) {
      Alert.alert('Information manquante', missing || 'Cette action n est pas disponible pour ce dossier.')
      return
    }
    onPress()
  }

  return (
    <Pressable
      onPress={handlePress}
      style={[styles.action, primary && styles.primaryAction, disabled && styles.disabled]}
    >
      <Ionicons name={icon} size={18} color={primary ? '#fff' : COLORS.primaryDark} />
      <Text style={[styles.label, primary && styles.primaryLabel]}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  compactRow: {
    marginTop: 4
  },
  action: {
    minHeight: 42,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#fff',
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  primaryAction: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primary
  },
  disabled: {
    opacity: 0.38
  },
  label: {
    color: COLORS.primaryDark,
    fontSize: 12,
    fontWeight: '900'
  },
  primaryLabel: {
    color: '#fff'
  }
})
