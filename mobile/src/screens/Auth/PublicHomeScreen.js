import React from 'react'
import { ImageBackground, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { COLORS } from '../../config/env'
import AppLogo from '../../components/AppLogo'
import PrimaryButton from '../../components/PrimaryButton'

const heroImage = require('../../../assets/home-hero.png')

const roleCards = [
  { title: 'Citoyens', text: 'Signaler vite avec GPS, photo ou live.', icon: 'megaphone', color: COLORS.primary },
  { title: 'Police', text: 'Recevoir, localiser et intervenir.', icon: 'shield-checkmark', color: COLORS.police },
  { title: 'Collaborateurs', text: 'Suivre les dossiers et campagnes.', icon: 'people', color: '#7c3aed' },
  { title: 'Admin', text: 'Piloter les chiffres et les utilisateurs.', icon: 'stats-chart', color: COLORS.primaryDark }
]

export default function PublicHomeScreen({ navigation }) {
  const insets = useSafeAreaInsets()
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <ImageBackground source={heroImage} resizeMode="cover" style={[styles.hero, { marginTop: Math.max(insets.top, 8) + 8 }]} imageStyle={styles.heroImage}>
        <View style={styles.overlay}>
          <View style={styles.brandRow}>
            <AppLogo size={58} />
            <View style={styles.brandTextBox}>
              <Text style={styles.brandName}>Signal-Moi</Text>
              <Text style={styles.brandSub}>Innovation & Citoyennete</Text>
            </View>
          </View>

          <View style={styles.heroCopy}>
            <Text style={styles.title}>Alerter. Localiser. Intervenir.</Text>
            <Text style={styles.subtitle}>
              Une plateforme citoyenne pour transmettre les urgences aux bonnes equipes, avec position GPS et suivi.
            </Text>
          </View>
        </View>
      </ImageBackground>

      <View style={styles.actions}>
        <PrimaryButton title="Se connecter" icon="log-in-outline" onPress={() => navigation.navigate('Login')} />
        <Pressable style={styles.registerButton} onPress={() => navigation.navigate('Register')}>
          <Ionicons name="person-add" size={20} color={COLORS.primary} />
          <Text style={styles.registerText}>Creer un compte citoyen</Text>
        </Pressable>
        <Pressable style={styles.offlineButton} onPress={() => navigation.navigate('OfflineReport')}>
          <Ionicons name="cloud-offline-outline" size={19} color={COLORS.muted} />
          <Text style={styles.offlineText}>Préparer un signalement hors connexion</Text>
        </Pressable>
      </View>

      <View style={styles.quickGrid}>
        {roleCards.map((item) => (
          <View key={item.title} style={styles.roleCard}>
            <View style={[styles.roleIcon, { backgroundColor: item.color }]}>
              <Ionicons name={item.icon} size={22} color="#fff" />
            </View>
            <Text style={styles.roleTitle}>{item.title}</Text>
            <Text style={styles.roleText}>{item.text}</Text>
          </View>
        ))}
      </View>

      <View style={styles.footerBand}>
        <Ionicons name="location" size={22} color={COLORS.accent} />
        <Text style={styles.footerText}>Service oriente terrain pour Sedhiou et les zones couvertes.</Text>
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f6fbfa'
  },
  content: {
    paddingBottom: 28
  },
  hero: {
    minHeight: 390,
    margin: 16,
    overflow: 'hidden',
    borderRadius: 28,
    backgroundColor: '#fff'
  },
  heroImage: {
    opacity: 1
  },
  overlay: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 20,
    paddingTop: 24,
    backgroundColor: 'rgba(8, 31, 27, 0.28)'
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },
  brandTextBox: {
    flex: 1
  },
  brandName: {
    color: '#fff',
    fontSize: 24,
    fontWeight: '900'
  },
  brandSub: {
    color: '#d6fffb',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 2,
    textTransform: 'uppercase'
  },
  heroCopy: {
    gap: 10,
    padding: 16,
    borderRadius: 20,
    backgroundColor: 'rgba(8, 31, 27, 0.72)'
  },
  title: {
    color: '#fff',
    fontSize: 32,
    lineHeight: 37,
    fontWeight: '900'
  },
  subtitle: {
    color: '#effffb',
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '700'
  },
  actions: {
    paddingHorizontal: 20,
    gap: 12
  },
  registerButton: {
    minHeight: 56,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 10
  },
  registerText: {
    color: COLORS.primary,
    fontWeight: '900',
    fontSize: 16
  },
  offlineButton: {
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8
  },
  offlineText: { color: COLORS.muted, fontSize: 13, fontWeight: '800' },
  quickGrid: {
    padding: 20,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12
  },
  roleCard: {
    width: '48%',
    minHeight: 154,
    borderRadius: 20,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 9,
    shadowColor: '#10201d',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.04,
    shadowRadius: 9,
    elevation: 2
  },
  roleIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center'
  },
  roleTitle: {
    color: COLORS.ink,
    fontSize: 16,
    fontWeight: '900'
  },
  roleText: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700'
  },
  footerBand: {
    marginHorizontal: 20,
    minHeight: 58,
    borderRadius: 18,
    backgroundColor: COLORS.primaryDark,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },
  footerText: {
    flex: 1,
    color: '#fff',
    fontWeight: '800',
    lineHeight: 20
  }
})
