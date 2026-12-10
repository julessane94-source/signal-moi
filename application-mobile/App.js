import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, Image, ImageBackground, KeyboardAvoidingView, Platform, Pressable,
  AppState, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, TextInput, View
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import * as Notifications from 'expo-notifications';
import { api, API_URL, getToken, saveToken, clearToken } from './src/api';
import { C, shadow } from './src/theme';
import LiveDirectScreen from './LiveDirectScreen';

WebBrowser.maybeCompleteAuthSession();
Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: true, shouldSetBadge: true }) });
const GOOGLE_WEB_CLIENT_ID = '912214570168-31s5lpn11tak5kfp3arplc0sbrq0vh1v.apps.googleusercontent.com';
const GOOGLE_ANDROID_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || '';
const TABS = [
  { id: 'home', label: 'Accueil', icon: 'home-outline' },
  { id: 'report', label: 'Signaler', icon: 'add-circle-outline' },
  { id: 'tracking', label: 'Suivi', icon: 'time-outline' },
  { id: 'vert', label: 'Vert', icon: 'leaf-outline' },
  { id: 'superman', label: 'SUPERMAN', icon: 'chatbubbles-outline' },
  { id: 'profile', label: 'Compte', icon: 'person-outline' }
];
const ADMIN_TABS = [
  { id: 'admin-home', label: 'Tableau', icon: 'grid-outline' },
  { id: 'admin-reports', label: 'Signalements', icon: 'alert-circle-outline' },
  { id: 'admin-vert', label: 'Vert', icon: 'leaf-outline' },
  { id: 'admin-users', label: 'Utilisateurs', icon: 'people-outline' },
  { id: 'superman', label: 'SUPERMAN', icon: 'chatbubbles-outline' },
  { id: 'profile', label: 'Compte', icon: 'person-outline' }
];
const POLICE_TABS = [
  { id: 'police-home', label: 'Tableau', icon: 'shield-checkmark-outline' },
  { id: 'police-alerts', label: 'Alertes', icon: 'alert-circle-outline' },
  { id: 'police-stats', label: 'Statistiques', icon: 'stats-chart-outline' },
  { id: 'superman', label: 'SUPERMAN', icon: 'chatbubbles-outline' },
  { id: 'profile', label: 'Compte', icon: 'person-outline' }
];
const COLLAB_TABS = [
  { id: 'collab-home', label: 'Tableau', icon: 'grid-outline' },
  { id: 'collab-cases', label: 'Dossiers', icon: 'folder-open-outline' },
  { id: 'collab-campaigns', label: 'Campagnes', icon: 'calendar-outline' },
  { id: 'collab-stats', label: 'Stats', icon: 'stats-chart-outline' },
  { id: 'superman', label: 'SUPERMAN', icon: 'chatbubbles-outline' },
  { id: 'profile', label: 'Compte', icon: 'person-outline' }
];
const ENVIRONMENT_TABS = [
  { id: 'vert-home', label: 'Tableau', icon: 'leaf-outline' },
  { id: 'vert-reports', label: 'Alertes', icon: 'alert-circle-outline' },
  { id: 'superman', label: 'SUPERMAN', icon: 'chatbubbles-outline' },
  { id: 'profile', label: 'Compte', icon: 'person-outline' }
];
const normalizeRole = role => String(role || '').trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
const isAdminRole = role => ['admin', 'administrateur'].includes(normalizeRole(role));
const isPoliceRole = role => ['commissariat', 'compte commissariat', 'police', 'policier', 'gendarmerie', 'force ordre'].includes(normalizeRole(role));
const isCollaboratorRole = role => ['collaborateur', 'collaborator'].includes(normalizeRole(role));
const isEnvironmentRole = role => ['environnement', 'environnementaliste', 'coordinateur vert', 'relais vert'].includes(normalizeRole(role));
const canManageEnvironmentAlerts = role => ['admin', 'administrateur', 'environnement', 'coordinateur vert'].includes(normalizeRole(role));
const homeTabForRole = role => isAdminRole(role) ? 'admin-home' : isPoliceRole(role) ? 'police-home' : isCollaboratorRole(role) ? 'collab-home' : isEnvironmentRole(role) ? 'vert-home' : 'home';
const CATEGORIES = [
  { id: 'dechets', label: 'Déchets', icon: 'trash-outline' },
  { id: 'eau', label: 'Eau', icon: 'water-outline' },
  { id: 'biodiversite', label: 'Biodiversité', icon: 'bug-outline' },
  { id: 'foret', label: 'Forêt', icon: 'leaf-outline' },
  { id: 'pollution', label: 'Pollution', icon: 'cloud-outline' },
  { id: 'erosion', label: 'Érosion', icon: 'earth-outline' },
  { id: 'climat', label: 'Climat', icon: 'sunny-outline' },
  { id: 'autre', label: 'Autre', icon: 'ellipsis-horizontal-circle-outline' }
];
const INCIDENTS = ['Sécurité publique', 'Voirie et éclairage', 'Incident urgent', 'Préoccupation communautaire', 'Autre'];
const statusLabel = (status) => ({
  nouveau: 'Nouveau', en_verification: 'En vérification', confirme: 'Confirmé',
  transmis: 'Transmis', en_cours: 'En cours', resolu: 'Résolu', rejete: 'Rejeté'
}[String(status || '').toLowerCase()] || status || 'En attente');
const formatDate = (value) => value ? new Date(value).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Date inconnue';

function Button({ title, onPress, secondary, disabled, icon, loading }) {
  return <Pressable onPress={onPress} disabled={disabled || loading} style={[styles.button, secondary && styles.buttonSecondary, (disabled || loading) && { opacity: 0.55 }]}>
    {loading ? <ActivityIndicator color={secondary ? C.green : C.white} /> : <>
      {icon ? <Ionicons name={icon} size={18} color={secondary ? C.green : C.white} /> : null}
      <Text style={[styles.buttonText, secondary && { color: C.green }]}>{title}</Text>
    </>}
  </Pressable>;
}
function Field({ label, value, onChangeText, placeholder, multiline, keyboardType, secureTextEntry }) {
  return <View style={styles.fieldWrap}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <TextInput
      value={value} onChangeText={onChangeText} placeholder={placeholder}
      placeholderTextColor="#9AA8A0" multiline={multiline} keyboardType={keyboardType || 'default'}
      secureTextEntry={secureTextEntry} style={[styles.input, multiline && styles.textArea]}
      textAlignVertical={multiline ? 'top' : 'center'} autoCapitalize={keyboardType === 'email-address' ? 'none' : 'sentences'}
    />
  </View>;
}
function SectionTitle({ title, action, onAction }) {
  return <View style={styles.sectionHead}><Text style={styles.sectionTitle}>{title}</Text>
    {action ? <Pressable onPress={onAction}><Text style={styles.sectionAction}>{action}</Text></Pressable> : null}
  </View>;
}
function Empty({ title, text }) {
  return <View style={styles.empty}><Ionicons name="file-tray-outline" size={28} color={C.muted} /><Text style={styles.emptyTitle}>{title}</Text><Text style={styles.emptyText}>{text}</Text></View>;
}

function AppContent() {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [tab, setTab] = useState('home');
  const [screen, setScreen] = useState('main');
  const [authMode, setAuthMode] = useState('login');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [dashboard, setDashboard] = useState(null);
  const [reports, setReports] = useState([]);
  const [environmentReports, setEnvironmentReports] = useState([]);
  const [plaidoyers, setPlaidoyers] = useState([]);
  const [signedPlaidoyerIds, setSignedPlaidoyerIds] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [registeredCampaignIds, setRegisteredCampaignIds] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [adminUsers, setAdminUsers] = useState([]);
  const [adminReports, setAdminReports] = useState([]);
  const [adminEnvironmentReports, setAdminEnvironmentReports] = useState([]);
  const [adminStats, setAdminStats] = useState(null);
  const [adminFormVisible, setAdminFormVisible] = useState(false);
  const [adminForm, setAdminForm] = useState({ id: null, prenom: '', nom: '', email: '', telephone: '', ville: 'Sédhiou', quartier: '', role: 'citoyen', password: '', is_active: true });
  const [adminFormBusy, setAdminFormBusy] = useState(false);
  const [policeDashboard, setPoliceDashboard] = useState(null);
  const [policeAlerts, setPoliceAlerts] = useState([]);
  const [policeStats, setPoliceStats] = useState(null);
  const [collabDashboard, setCollabDashboard] = useState(null);
  const [collabStats, setCollabStats] = useState(null);
  const [collabCampaignForm, setCollabCampaignForm] = useState({ titre: '', description: '', type: 'sensibilisation', dateDebut: '', dateFin: '', lieu: '', capaciteMax: '100' });
  const [collabCampaignFormVisible, setCollabCampaignFormVisible] = useState(false);
  const [collabReports, setCollabReports] = useState([]);
  const [collabFollowed, setCollabFollowed] = useState([]);
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [reportMode, setReportMode] = useState('citoyen');
  const [reportTitle, setReportTitle] = useState('');
  const [reportDescription, setReportDescription] = useState('');
  const [reportType, setReportType] = useState(INCIDENTS[0]);
  const [environmentCategory, setEnvironmentCategory] = useState('dechets');
  const [commune, setCommune] = useState('Sédhiou');
  const [locality, setLocality] = useState('');
  const [coords, setCoords] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [anonymous, setAnonymous] = useState(false);
  const [pending, setPending] = useState([]);
  const [authFirst, setAuthFirst] = useState('');
  const [authLast, setAuthLast] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authCity, setAuthCity] = useState('Sédhiou');
  const [authDistrict, setAuthDistrict] = useState('');
  const [registrationNotice, setRegistrationNotice] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [homePage, setHomePage] = useState({});
  const [homeSlides, setHomeSlides] = useState([]);
  const [slideIndex, setSlideIndex] = useState(0);
  const [weather, setWeather] = useState(null);
  const [weatherBusy, setWeatherBusy] = useState(false);
  const [weatherAlertsEnabled, setWeatherAlertsEnabled] = useState(false);
  const [climateAlerts, setClimateAlerts] = useState([]);
  const [climateCommune, setClimateCommune] = useState('');
  const [supermanInput, setSupermanInput] = useState('');
  const [supermanMessages, setSupermanMessages] = useState([{ from: 'bot', text: 'Bonjour ! Je suis SUPERMAN, votre assistant Signal-Moi. Je peux vous aider à signaler un problème, suivre un dossier, participer à une campagne ou comprendre les services de la plateforme.' }]);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleRequest, googleResponse, promptGoogleAsync] = Google.useAuthRequest({
    webClientId: GOOGLE_WEB_CLIENT_ID,
    androidClientId: GOOGLE_ANDROID_CLIENT_ID || 'missing-android-client.apps.googleusercontent.com',
    scopes: ['openid', 'profile', 'email']
  });

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    return hour < 12 ? 'Bonjour' : hour < 18 ? 'Bon après-midi' : 'Bonsoir';
  }, []);

  useEffect(() => {
    (async () => {
      const stored = await getToken();
      if (!stored) return;
      try {
        const result = await api('/auth/me');
        setToken(stored);
        setUser(result.user);
        setTab(homeTabForRole(result.user?.role));
      } catch {
        await clearToken();
      }
    })();
  }, []);

  useEffect(() => {
    api('/pages/home').then(page => {
      setHomePage(page || {});
      const images = Array.isArray(page?.images) ? page.images : Array.isArray(page?.home_page?.images) ? page.home_page.images : [];
      const base = API_URL.replace(/\/api\/?$/, '');
      setHomeSlides(images.filter(Boolean).map((item, index) => {
        const raw = typeof item === 'string' ? item : item.url || item.src || item.image;
        if (!raw) return null;
        return { uri: /^https?:\/\//i.test(raw) || raw.startsWith('data:') ? raw : base + (raw.startsWith('/') ? '' : '/') + raw, title: item.title || page?.heroText || 'La voix des communautés', text: item.description || page?.content || 'Signaler, agir et suivre les réponses au sein de votre communauté.', key: String(index) };
      }).filter(Boolean));
    }).catch(() => {});
    AsyncStorage.getItem('signal_moi_weather_alerts_enabled').then(value => setWeatherAlertsEnabled(value === 'true')).catch(() => {});
    if (Platform.OS === 'android') Notifications.setNotificationChannelAsync('signal-moi-alerts', { name: 'Alertes Signal-Moi', importance: Notifications.AndroidImportance.HIGH, vibrationPattern: [0, 250, 250, 250], lightColor: '#087B55' }).catch(() => {});
  }, []);

  useEffect(() => {
    if (homeSlides.length < 2) return undefined;
    const timer = setInterval(() => setSlideIndex(index => (index + 1) % homeSlides.length), 5500);
    return () => clearInterval(timer);
  }, [homeSlides.length]);

  useEffect(() => {
    if (token && user) loadData();
  }, [token, user?.role]);

  useEffect(() => {
    if (!token || !user || !weatherAlertsEnabled) return undefined;
    const syncWhenActive = state => {
      if (state === 'active') syncClimateAlerts({ silent: true });
    };
    syncClimateAlerts({ silent: true });
    const subscription = AppState.addEventListener('change', syncWhenActive);
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') syncClimateAlerts({ silent: true });
    }, 3 * 60 * 60 * 1000);
    return () => { subscription.remove(); clearInterval(interval); };
  }, [token, user?.ville, user?.commune, weatherAlertsEnabled]);

  useEffect(() => {
    async function finishGoogleSignIn() {
      if (googleResponse?.type !== 'success') return;
      const idToken = googleResponse.authentication?.idToken || googleResponse.params?.id_token;
      if (!idToken) {
        Alert.alert('Connexion Google', 'Google n’a pas renvoyé de jeton d’identification.');
        return;
      }
      setGoogleBusy(true);
      try {
        const result = await api('/auth/google', { method: 'POST', body: { idToken } });
        await saveToken(result.token);
        setToken(result.token);
        setUser(result.user);
        setScreen('main');
        setTab(homeTabForRole(result.user?.role));
      } catch (e) {
        Alert.alert('Connexion Google impossible', e.message || 'Vérifiez la configuration Google.');
      } finally {
        setGoogleBusy(false);
      }
    }
    finishGoogleSignIn();
  }, [googleResponse]);

  function startGoogleSignIn() {
    if (Platform.OS === 'android' && !GOOGLE_ANDROID_CLIENT_ID) {
      Alert.alert(
        'Configuration Google nécessaire',
        'Il manque le client OAuth Android pour le package sn.signalmoi.citoyen. Il doit être créé dans Google Cloud avec l’empreinte SHA-1 de signature de cette application.'
      );
      return;
    }
    if (!googleRequest) {
      Alert.alert('Google en préparation', 'Réessayez dans quelques secondes.');
      return;
    }
    promptGoogleAsync();
  }

  async function loadData() {
    setError('');
    try {
      if (isAdminRole(user?.role)) {
        const results = await Promise.allSettled([
          api('/admin/users'), api('/admin/signalements'), api('/admin/statistics'),
          api('/admin/campagnes'), api('/citizen/notifications'),
          api('/environmental/reports?limit=100'), AsyncStorage.getItem('signal_moi_pending_reports')
        ]);
        const value = (index, fallback = null) => results[index].status === 'fulfilled' ? results[index].value : fallback;
        const usersResult = value(0, []);
        const reportsResult = value(1, []);
        const campaignsResult = value(3, []);
        const notesResult = value(4, { notifications: [] });
        const environmentalResult = value(5, { reports: [] });
        const queue = value(6, null);
        setAdminUsers(Array.isArray(usersResult) ? usersResult : usersResult.users || []);
        setAdminReports(Array.isArray(reportsResult) ? reportsResult : reportsResult.signalements || []);
        setAdminEnvironmentReports(environmentalResult.reports || []);
        setAdminStats(value(2));
        setCampaigns(Array.isArray(campaignsResult) ? campaignsResult : campaignsResult.campagnes || []);
        setNotifications(notesResult.notifications || []);
        setPending(queue ? JSON.parse(queue) : []);
        if (results.slice(0, 6).some(result => result.status === 'rejected')) {
          setError('Certaines données administrateur ou Signal-Moi Vert n’ont pas pu être chargées. Tirez vers le bas pour réessayer.');
        }
        return;
      }
      if (isEnvironmentRole(user?.role)) {
        const results = await Promise.allSettled([
          api('/environmental/reports?limit=100'), api('/environmental/reports/summary'),
          api('/citizen/notifications')
        ]);
        const value = (index, fallback = null) => results[index].status === 'fulfilled' ? results[index].value : fallback;
        const alerts = value(0, { reports: [] });
        const notes = value(2, { notifications: [] });
        setAdminEnvironmentReports(alerts.reports || []);
        setAdminStats(value(1));
        setNotifications(notes.notifications || []);
        if (results.some(result => result.status === 'rejected')) {
          setError('Certaines données de votre espace Vert n’ont pas pu être chargées. Vérifiez votre commune d’affectation puis actualisez.');
        }
        return;
      }
      if (isPoliceRole(user?.role)) {
        const results = await Promise.allSettled([
          api('/law-enforcement/dashboard'), api('/law-enforcement/alerts'), api('/law-enforcement/statistics')
        ]);
        const value = (index, fallback = null) => results[index].status === 'fulfilled' ? results[index].value : fallback;
        const dash = value(0, {});
        const alerts = value(1, []);
        setPoliceDashboard(dash);
        setPoliceAlerts(Array.isArray(alerts) ? alerts : alerts.alerts || dash.alerts || []);
        setPoliceStats(value(2));
        if (results.some(result => result.status === 'rejected')) setError('Certaines données de votre espace police n’ont pas pu être chargées.');
        return;
      }
      if (isCollaboratorRole(user?.role)) {
        const results = await Promise.allSettled([
          api('/collaborator/dashboard'), api('/collaborator/signalements'),
          api('/collaborator/campaigns'), api('/collaborator/statistics'),
          api('/collaborator/followed'), api('/collaborator/notifications')
        ]);
        const value = (index, fallback = null) => results[index].status === 'fulfilled' ? results[index].value : fallback;
        const dash = value(0, {});
        const cases = value(1, []);
        const ownCampaigns = value(2, []);
        const followed = value(4, []);
        const notes = value(5, []);
        setCollabDashboard(dash);
        setCollabStats(value(3));
        setCollabReports(Array.isArray(cases) ? cases : cases.signalements || []);
        setCampaigns(Array.isArray(ownCampaigns) ? ownCampaigns : ownCampaigns.campaigns || []);
        setCollabFollowed(Array.isArray(followed) ? followed : followed.items || []);
        setNotifications(Array.isArray(notes) ? notes.map(n => ({ id: n.id, titre: n.title, message: n.message, created_at: n.timestamp, est_lu: n.isRead })) : []);
        if (results.some(result => result.status === 'rejected')) setError('Certaines données de votre espace partenaire n’ont pas pu être chargées.');
        return;
      }
      const [dash, myReports, env, campaignList, notes, queue, plaidoyerList, signedList] = await Promise.all([
        api('/citizen/dashboard'),
        api('/citizen/signalements'),
        api('/environmental/reports?limit=50'),
        api('/campagnes?limit=8'),
        api('/citizen/notifications'),
        AsyncStorage.getItem('signal_moi_pending_reports'),
        api('/plaidoyers'),
        api(`/plaidoyers/signed/user/${encodeURIComponent(user?.id || '')}`)
      ]);
      setDashboard(dash.dashboard || null);
      setReports(myReports.signalements || []);
      setEnvironmentReports(env.reports || []);
      setCampaigns(Array.isArray(campaignList) ? campaignList : []);
      setRegisteredCampaignIds((dash.dashboard?.inscriptions || []).map(item => String(item.campagne_id)));
      setNotifications(notes.notifications || []);
      setPending(queue ? JSON.parse(queue) : []);
      setPlaidoyers(Array.isArray(plaidoyerList) ? plaidoyerList : plaidoyerList.plaidoyers || []);
      setSignedPlaidoyerIds((Array.isArray(signedList) ? signedList : signedList.plaidoyers || []).map(item => String(item.id)));
    } catch (e) {
      setError(e.message || 'Impossible de charger vos informations.');
    }
  }

  async function refresh() {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }

  async function signIn() {
    if (!email.trim() || !password) return Alert.alert('Connexion', 'Saisissez votre adresse e-mail et votre mot de passe.');
    setBusy(true);
    try {
      const result = await api('/auth/login', { method: 'POST', body: { email: email.trim().toLowerCase(), password } });
      await saveToken(result.token);
      setToken(result.token);
      setUser(result.user);
      setScreen('main');
      setTab(homeTabForRole(result.user?.role));
      setPassword('');
    } catch (e) { Alert.alert('Connexion impossible', e.message); }
    finally { setBusy(false); }
  }

  async function register() {
    if (!authFirst.trim() || !authLast.trim() || !email.trim() || !password || !authPhone.trim() || !authCity.trim()) {
      return Alert.alert('Inscription', 'Renseignez le prénom, le nom, l’e-mail, le mot de passe, le téléphone et la ville.');
    }
    setBusy(true);
    try {
      const result = await api('/auth/register', { method: 'POST', body: {
        firstName: authFirst.trim(), lastName: authLast.trim(), email: email.trim().toLowerCase(),
        password, phone: authPhone.trim(), city: authCity.trim(), district: authDistrict.trim()
      }});
      setRegistrationNotice(result.message || 'Votre compte a été créé. Consultez votre boîte e-mail pour confirmer votre adresse avant de vous connecter.');
      setAuthMode('login');
      setPassword('');
    } catch (e) { Alert.alert('Inscription impossible', e.message); }
    finally { setBusy(false); }
  }

  async function resendRegistrationVerification() {
    if (!email.trim()) return Alert.alert('Adresse e-mail requise', 'Saisissez l’adresse utilisée lors de votre inscription.');
    setBusy(true);
    try {
      const result = await api('/auth/resend-verification', { method: 'POST', body: { email: email.trim().toLowerCase() } });
      Alert.alert('Demande prise en compte', result.message || 'Si le compte attend une vérification, un nouveau lien vient d’être envoyé.');
    } catch (e) {
      Alert.alert('Envoi impossible', e.message || 'Le lien de vérification ne peut pas être renvoyé pour le moment.');
    } finally { setBusy(false); }
  }

  async function requestPasswordCode() {
    if (!email.trim()) return Alert.alert('Mot de passe oublié', 'Saisissez votre adresse e-mail.');
    setBusy(true);
    try {
      const result = await api('/auth/forgot-password', { method: 'POST', body: { email: email.trim().toLowerCase() } });
      Alert.alert('Demande traitée', result.message || 'Si cette adresse correspond à un compte, un code a été envoyé.');
    } catch (e) { Alert.alert('Envoi impossible', e.message); }
    finally { setBusy(false); }
  }

  async function resetPassword() {
    if (!email.trim() || !resetCode.trim() || !newPassword) return Alert.alert('Réinitialisation', 'Renseignez l’e-mail, le code reçu et le nouveau mot de passe.');
    setBusy(true);
    try {
      const result = await api('/auth/reset-password', { method: 'POST', body: {
        email: email.trim().toLowerCase(), code: resetCode.trim(), password: newPassword
      }});
      Alert.alert('Mot de passe modifié', result.message || 'Vous pouvez maintenant vous connecter.');
      setAuthMode('login'); setPassword(newPassword); setNewPassword(''); setResetCode('');
    } catch (e) { Alert.alert('Réinitialisation impossible', e.message); }
    finally { setBusy(false); }
  }

  async function signPlaidoyer(item) {
    if (!token) { setScreen('auth'); return; }
    const id = String(item.id);
    if (signedPlaidoyerIds.includes(id)) return;
    setBusy(true);
    try {
      await api(`/plaidoyers/${encodeURIComponent(id)}/sign`, { method: 'POST', body: {} });
      setSignedPlaidoyerIds(current => [...current, id]);
      Alert.alert('Signature enregistrée', 'Merci pour votre engagement citoyen.');
    } catch (e) { Alert.alert('Signature impossible', e.message || 'Réessayez plus tard.'); }
    finally { setBusy(false); }
  }

  async function toggleCampaignRegistration(campaign) {
    if (!token) { setAuthMode('login'); setScreen('auth'); return; }
    const id = String(campaign.id);
    const registered = registeredCampaignIds.includes(id);
    setBusy(true);
    try {
      const result = await api(`/campagnes/${encodeURIComponent(id)}/inscrire`, { method: registered ? 'DELETE' : 'POST' });
      setRegisteredCampaignIds(current => registered ? current.filter(value => value !== id) : [...current, id]);
      Alert.alert(registered ? 'Désinscription' : 'Inscription confirmée', result.message || (registered ? 'Vous êtes désinscrit.' : 'Vous participez à cette campagne.'));
    } catch (e) { Alert.alert('Inscription impossible', e.message); }
    finally { setBusy(false); }
  }

  async function openNotifications() {
    setScreen('notifications');
    if (!token) return;
    try {
      await api('/auth/notifications/read-all', { method: 'PATCH' });
      setNotifications(current => current.map(item => ({ ...item, est_lu: true })));
    } catch {}
  }

  async function signOut() {
    await clearToken();
    setToken(null); setUser(null); setDashboard(null);
    setAdminUsers([]); setAdminReports([]); setAdminEnvironmentReports([]); setAdminStats(null);
    setPoliceDashboard(null); setPoliceAlerts([]); setPoliceStats(null);
    setCollabDashboard(null); setCollabReports([]); setCollabFollowed([]);
    setScreen('main'); setTab('home');
  }

  async function syncClimateAlerts({ requestPermission = false, silent = false } = {}) {
    try {
      let permission = await Notifications.getPermissionsAsync();
      if (!permission.granted && requestPermission) permission = await Notifications.requestPermissionsAsync();
      if (!permission.granted && permission.status !== 'granted') {
        if (!silent) Alert.alert('Notifications désactivées', 'Autorisez les notifications dans les paramètres du téléphone pour recevoir les alertes climatiques.');
        return false;
      }
      let commune = String(user?.ville || user?.commune || '').trim();
      if (!commune) {
        const locationPermission = await Location.requestForegroundPermissionsAsync();
        if (locationPermission.status !== 'granted') {
          if (!silent) Alert.alert('Commune nécessaire', 'Renseignez votre ville dans votre profil ou autorisez temporairement la localisation pour identifier votre commune.');
          return false;
        }
        const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        setCoords({ latitude: position.coords.latitude, longitude: position.coords.longitude });
        const places = await Location.reverseGeocodeAsync({ latitude: position.coords.latitude, longitude: position.coords.longitude });
        const place = places?.[0] || {};
        commune = String(place.subregion || place.city || place.district || place.region || '').trim();
      }
      if (!commune) throw new Error('Impossible d’identifier votre commune. Renseignez-la dans votre profil.');
      const encodedCommune = encodeURIComponent(commune);
      await api('/environmental/climate/subscriptions', { method: 'POST', body: { commune } });
      const [forecastResult, savedResult] = await Promise.all([
        api('/environmental/climate/forecast?commune=' + encodedCommune),
        api('/environmental/climate/alerts')
      ]);
      const forecast = forecastResult.forecast || {};
      const combined = [
        ...(Array.isArray(forecast.alerts) ? forecast.alerts.map(item => ({ ...item, forecast_date: item.date })) : []),
        ...(Array.isArray(savedResult.alerts) ? savedResult.alerts : [])
      ];
      const unique = new Map();
      combined.forEach(item => {
        const date = String(item.forecast_date || item.date || '').slice(0, 10);
        const code = item.alert_code || item.code || item.title || 'climat';
        const key = [commune.toLowerCase(), code, date].join('|');
        if (date && !unique.has(key)) unique.set(key, { ...item, date, key });
      });
      const alerts = Array.from(unique.values()).sort((a, b) => a.date.localeCompare(b.date));
      setClimateCommune(commune);
      setClimateAlerts(alerts);
      setNotifications(current => {
        const localItems = alerts.map(item => ({
          id: 'climate-' + item.key,
          titre: item.title || 'Alerte climatique · ' + commune,
          message: item.message || 'Phénomène climatique à surveiller.',
          created_at: new Date().toISOString(),
          est_lu: false,
          type: 'climat'
        }));
        const existing = new Set(current.map(item => String(item.id)));
        return [...localItems.filter(item => !existing.has(String(item.id))), ...current].slice(0, 100);
      });
      let scheduledKeys = {};
      try { scheduledKeys = JSON.parse((await AsyncStorage.getItem('signal_moi_climate_scheduled')) || '{}'); } catch {}
      const now = Date.now();
      for (const alert of alerts) {
        if (scheduledKeys[alert.key]) continue;
        const date = new Date(alert.date + 'T07:30:00');
        const trigger = Number.isFinite(date.getTime()) && date.getTime() > now + 5 * 60 * 1000 ? date : null;
        const identifier = await Notifications.scheduleNotificationAsync({
          content: {
            title: alert.title || 'Vigilance climatique · ' + commune,
            body: (alert.message || 'Un phénomène climatique nécessite votre attention.') + ' Commune : ' + commune + '. Prévision indicative, consultez les consignes officielles.',
            sound: true,
            data: { kind: 'signal-moi-climate', commune, alertKey: alert.key }
          },
          trigger
        });
        scheduledKeys[alert.key] = identifier;
      }
      await AsyncStorage.setItem('signal_moi_climate_scheduled', JSON.stringify(scheduledKeys));
      setWeatherAlertsEnabled(true);
      await AsyncStorage.setItem('signal_moi_weather_alerts_enabled', 'true');
      if (!silent) Alert.alert(
        'Vigilance climatique activée',
        alerts.length
          ? 'Votre téléphone est abonné aux alertes de ' + commune + '. ' + alerts.length + ' phénomène(s) détecté(s) sur les prévisions disponibles. Les alertes sont synchronisées lorsque vous ouvrez l’application.'
          : 'Votre téléphone est maintenant abonné aux alertes de ' + commune + '. Aucun seuil de vigilance n’est actuellement atteint ; les prévisions seront vérifiées à la prochaine ouverture de l’application.'
      );
      return true;
    } catch (e) {
      if (!silent) Alert.alert('Synchronisation climatique impossible', e.message || 'Réessayez lorsque la connexion sera rétablie.');
      return false;
    }
  }

  async function enableWeatherAlerts() {
    setWeatherBusy(true);
    try { await syncClimateAlerts({ requestPermission: true }); }
    finally { setWeatherBusy(false); }
  }

  async function refreshWeather() {
    setWeatherBusy(true);
    try {
      let point = coords;
      if (!point) {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (permission.status !== 'granted') throw new Error('Autorisez la localisation pour consulter la météo locale.');
        const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        point = { latitude: current.coords.latitude, longitude: current.coords.longitude };
        setCoords(point);
      }
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${point.latitude}&longitude=${point.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&timezone=auto`;
      const response = await fetch(url);
      if (!response.ok) throw new Error('Le service météo est momentanément indisponible.');
      setWeather(await response.json());
      if (weatherAlertsEnabled) await syncClimateAlerts({ silent: true });
    } catch (e) { Alert.alert('Météo indisponible', e.message); }
    finally { setWeatherBusy(false); }
  }

  function sendSupermanMessage(value = supermanInput) {
    const question = String(value || '').trim();
    if (!question) return;
    const clean = question.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    const topics = [
      { words: ['signalement','signaler','incident','gps','localisation','photo','video'], reply: 'Pour faire un signalement : ouvrez « Signaler », choisissez le type de problème, décrivez les faits, ajoutez le lieu ou le GPS si vous le souhaitez, puis transmettez. Vous pourrez suivre son évolution dans « Suivi ».' },
      { words: ['campagne','participer','inscrire'], reply: 'Ouvrez la rubrique « Campagnes », choisissez une initiative et appuyez sur « Participer ». Vous pourrez retrouver les informations de la campagne dans la liste.' },
      { words: ['meteo','pluie','orage','chaleur','alerte'], reply: 'La rubrique météo permet de consulter les prévisions locales et d’activer des notifications en cas de fortes pluies, d’orages ou de vents forts. La localisation GPS doit être autorisée.' },
      { words: ['police','urgence','live','securite','violence','accident'], reply: 'Les services de police et de gendarmerie disposent d’un espace sécurisé pour consulter les alertes qui leur sont accessibles, prendre un dossier en charge et actualiser son état.' },
      { words: ['collaborateur','association','ong','plaidoyer','statistique'], reply: 'Les partenaires peuvent consulter les dossiers correspondant à leurs domaines, suivre les signalements, gérer leurs campagnes et consulter les statistiques selon leurs autorisations.' },
      { words: ['admin','administrateur','utilisateur','compte'], reply: 'L’espace administrateur permet de superviser les signalements, les comptes utilisateurs, les campagnes et les statistiques. Les actions disponibles dépendent des droits du compte.' },
      { words: ['notification','alerte'], reply: 'Consultez la cloche en haut de l’écran pour lire les notifications Signal-Moi. Vous pouvez autoriser les notifications dans les préférences du compte.' }
    ];
    const match = topics.find(topic => topic.words.some(word => clean.includes(word)));
    const reply = /^(bonjour|salut|bonsoir|salam)/.test(clean)
      ? 'Bonjour ! Je suis SUPERMAN, votre assistant Signal-Moi. Posez-moi une question sur les signalements, la météo, les campagnes, les notifications ou votre espace utilisateur.'
      : match?.reply || 'Je n’ai pas encore la réponse précise à cette question. Essayez avec les mots « signalement », « campagne », « météo », « police », « collaborateur », « administrateur » ou « notifications ».';
    setSupermanMessages(current => [...current, { from: 'user', text: question }, { from: 'bot', text: reply }]);
    setSupermanInput('');
  }

  function renderSuperman() {
    return <View style={{ flex: 1, paddingHorizontal: 16, paddingBottom: 10 }}>
      <View style={styles.supermanHero}><View style={styles.supermanAvatar}><Ionicons name="chatbubbles" size={27} color={C.white} /></View><View style={{ flex: 1 }}><Text style={styles.supermanTitle}>SUPERMAN</Text><Text style={styles.supermanSub}>Votre assistant Signal-Moi</Text></View><View style={styles.onlineDot} /></View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 10, paddingVertical: 12 }}>
        {supermanMessages.map((item, index) => <View key={index} style={[styles.chatBubble, item.from === 'user' ? styles.chatUser : styles.chatBot]}><Text style={[styles.chatText, item.from === 'user' && { color: C.white }]}>{item.text}</Text></View>)}
      </ScrollView>
      <View style={styles.chatQuickRow}>{['Signaler un problème', 'Alertes météo', 'Participer à une campagne'].map(item => <Pressable key={item} onPress={() => sendSupermanMessage(item)} style={styles.chatQuick}><Text style={styles.chatQuickText}>{item}</Text></Pressable>)}</View>
      <View style={styles.chatInputRow}><TextInput value={supermanInput} onChangeText={setSupermanInput} placeholder="Posez votre question..." style={styles.chatInput} multiline /><Pressable onPress={() => sendSupermanMessage()} style={styles.chatSend}><Ionicons name="send" size={19} color={C.white} /></Pressable></View>
    </View>;
  }

  async function locate() {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        Alert.alert('Localisation désactivée', 'Vous pouvez continuer sans GPS et préciser le quartier manuellement.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCoords({ latitude: position.coords.latitude, longitude: position.coords.longitude });
      Alert.alert('Position ajoutée', 'La position GPS sera jointe à votre signalement.');
    } catch { Alert.alert('GPS indisponible', 'Saisissez votre quartier ou votre localité manuellement.'); }
  }

  async function pickPhoto() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return Alert.alert('Autorisation requise', 'Autorisez l’accès aux photos pour joindre une preuve.');
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], allowsEditing: false, quality: 0.82, videoMaxDuration: 45 });
    if (!result.canceled && result.assets?.[0]) setPhoto(result.assets[0]);
  }

  async function saveOfflineDraft(payload) {
    const current = await AsyncStorage.getItem('signal_moi_pending_reports');
    const queue = current ? JSON.parse(current) : [];
    queue.unshift({ ...payload, savedAt: new Date().toISOString() });
    await AsyncStorage.setItem('signal_moi_pending_reports', JSON.stringify(queue.slice(0, 20)));
    setPending(queue.slice(0, 20));
  }

  async function submitReport() {
    if (!token) { setAuthMode('login'); setScreen('auth'); return; }
    if (!reportTitle.trim() || !reportDescription.trim()) return Alert.alert('Informations manquantes', 'Ajoutez un titre et une description.');
    if (reportMode === 'vert' && !commune.trim()) return Alert.alert('Commune requise', 'Indiquez la commune concernée.');
    setBusy(true);
    const payload = {
      mode: reportMode, title: reportTitle.trim(), description: reportDescription.trim(),
      type: reportType, category: environmentCategory, commune: commune.trim(),
      locality: locality.trim(), latitude: coords?.latitude ?? null, longitude: coords?.longitude ?? null,
      anonymous, photo: photo ? { uri: photo.uri, fileName: photo.fileName || null, mimeType: photo.mimeType || null, type: photo.type || 'image' } : null,
      clientRequestId: reportMode === 'vert' ? 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, ch => { const r = Math.random() * 16 | 0; return (ch === 'x' ? r : (r & 0x3 | 0x8)).toString(16); }) : null
    };
    try {
      if (reportMode === 'vert') {
        await api('/environmental/reports', { method: 'POST', body: {
          clientRequestId: payload.clientRequestId,
          title: payload.title, description: payload.description, category: payload.category,
          commune: payload.commune, locality: payload.locality || null,
          latitude: payload.latitude, longitude: payload.longitude
        }});
      } else {
        const form = new FormData();
        form.append('titre', payload.title);
        form.append('description', payload.description);
        form.append('type', payload.type);
        form.append('localisation', payload.locality || payload.commune || user?.ville || 'Sédhiou');
        form.append('latitude', payload.latitude == null ? '' : String(payload.latitude));
        form.append('longitude', payload.longitude == null ? '' : String(payload.longitude));
        form.append('estAnonyme', anonymous ? 'true' : 'false');
        if (photo) form.append('fichiers', { uri: photo.uri, name: photo.fileName || (photo.type === 'video' ? 'preuve.mp4' : 'preuve.jpg'), type: photo.mimeType || (photo.type === 'video' ? 'video/mp4' : 'image/jpeg') });
        await api('/signalements', { method: 'POST', body: form });
      }
      Alert.alert('Signalement envoyé', 'Votre contribution a été transmise à Signal-Moi.');
      setReportTitle(''); setReportDescription(''); setPhoto(null); setCoords(null); setLocality(''); setAnonymous(false);
      setTab('tracking');
      await loadData();
    } catch (e) {
      await saveOfflineDraft(payload);
      Alert.alert('Envoi non abouti', `${e.message}\n\nVotre texte a été conservé dans les brouillons de cet appareil. Vous pourrez réessayer lorsque la connexion sera rétablie.`);
    } finally { setBusy(false); }
  }

  async function retryDraft(item, index) {
    setBusy(true);
    try {
      if (item.mode === 'vert') {
        await api('/environmental/reports', { method: 'POST', body: {
          clientRequestId: item.clientRequestId || 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
            const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
          }),
          title: item.title, description: item.description, category: item.category,
          commune: item.commune, locality: item.locality || null,
          latitude: item.latitude, longitude: item.longitude
        }});
      } else {
        const form = new FormData();
        form.append('titre', item.title);
        form.append('description', item.description);
        form.append('type', item.type);
        form.append('localisation', item.locality || item.commune || user?.ville || 'Sédhiou');
        if (item.latitude != null && item.longitude != null) {
          form.append('latitude', String(item.latitude));
          form.append('longitude', String(item.longitude));
        }
        form.append('estAnonyme', item.anonymous ? 'true' : 'false');
        if (item.photo?.uri) form.append('fichiers', { uri: item.photo.uri, name: item.photo.fileName || (item.photo.type === 'video' ? 'preuve.mp4' : 'preuve.jpg'), type: item.photo.mimeType || (item.photo.type === 'video' ? 'video/mp4' : 'image/jpeg') });
        await api('/signalements', { method: 'POST', body: form });
      }
      const next = pending.filter((_, i) => i !== index);
      setPending(next);
      await AsyncStorage.setItem('signal_moi_pending_reports', JSON.stringify(next));
      await loadData();
      Alert.alert('Brouillon transmis', 'Votre signalement a été envoyé.');
    } catch (e) { Alert.alert('Nouvel essai impossible', e.message); }
    finally { setBusy(false); }
  }

  function renderPublicHome() {
    const slide = homeSlides[slideIndex] || null;
    return <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <ImageBackground source={slide?.uri ? { uri: slide.uri } : require('./assets/home-hero.png')} style={styles.homeCarousel} imageStyle={styles.homeCarouselImage}>
        <View style={styles.homeCarouselOverlay}>
          <Text style={styles.eyebrow}>LA VOIX DES COMMUNAUTÉS</Text>
          <Text style={styles.homeCarouselTitle}>{slide?.title || homePage?.title || homePage?.heroText || 'Ensemble, faisons avancer nos communautés.'}</Text>
          <Text style={styles.homeCarouselText}>{slide?.text || homePage?.content || 'Une plateforme citoyenne pour signaler les problèmes, suivre les actions et participer au développement local.'}</Text>
          <View style={styles.carouselDots}>{(homeSlides.length ? homeSlides : [{key:'a'},{key:'b'},{key:'c'}]).slice(0,5).map((item,index)=><Pressable key={item.key || index} onPress={()=>setSlideIndex(index % Math.max(homeSlides.length,1))} style={[styles.carouselDot,index===slideIndex&&styles.carouselDotActive]} />)}</View>
        </View>
      </ImageBackground>
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>SIGNAL-MOI · SÉNÉGAL</Text>
        <Text style={styles.heroGreeting}>Un problème dans votre quartier ? Votre signalement compte.</Text>
        <Text style={styles.heroSub}>Décrivez une situation, ajoutez sa localisation et suivez son traitement par les services concernés.</Text>
        <Button title="Se connecter" icon="log-in-outline" onPress={() => setScreen('auth')} />
        <Button title="Créer un compte citoyen" secondary icon="person-add-outline" onPress={() => { setAuthMode('register'); setScreen('auth'); }} />
      </View>
      <SectionTitle title="Une plateforme, plusieurs actions" />
      <View style={styles.quickGrid}>
        <Quick icon="alert-circle-outline" title="Signalements" subtitle="Voir et signaler un problème" onPress={() => setScreen('auth')} />
        <Quick icon="leaf-outline" title="Signal-Moi Vert" subtitle="Protéger l’environnement" onPress={() => setTab('vert')} />
        <Quick icon="calendar-outline" title="Campagnes" subtitle="Découvrir les initiatives" onPress={() => setScreen('auth')} />
        <Quick icon="megaphone-outline" title="Plaidoyers" subtitle="Soutenir une cause locale" onPress={() => setScreen('auth')} />
      </View>
      <View style={styles.weatherCard}>
        <View style={styles.weatherHead}><View style={styles.weatherIcon}><Ionicons name="partly-sunny" size={23} color={C.orange} /></View><View style={{ flex: 1 }}><Text style={styles.weatherTitle}>Vigilance météo locale</Text><Text style={styles.weatherSub}>Prévisions et alertes de fortes pluies, orages et vents forts</Text></View></View>
        <Text style={styles.weatherHint}>Abonnez-vous aux alertes climatiques de votre commune. Les prévisions Signal-Moi Vert sont resynchronisées à l’ouverture de l’application et à son retour au premier plan.</Text>
        <Button title="Activer les alertes météo" icon="notifications-outline" onPress={enableWeatherAlerts} loading={weatherBusy} />
      </View>
      <SectionTitle title="Comment ça marche ?" />
      <View style={styles.stepCard}><Text style={styles.stepNumber}>01 · DÉCRIRE</Text><Text style={styles.cardTitle}>Expliquez la situation</Text><Text style={styles.cardSub}>Choisissez une catégorie et donnez les informations utiles aux équipes.</Text></View>
      <View style={styles.stepCard}><Text style={styles.stepNumber}>02 · LOCALISER</Text><Text style={styles.cardTitle}>Indiquez le lieu</Text><Text style={styles.cardSub}>Ajoutez votre quartier ou autorisez le GPS pour une localisation plus précise. Le GPS reste facultatif.</Text></View>
      <View style={styles.stepCard}><Text style={styles.stepNumber}>03 · SUIVRE</Text><Text style={styles.cardTitle}>Restez informé</Text><Text style={styles.cardSub}>Retrouvez vos contributions, leurs statuts et les notifications dans votre espace personnel.</Text></View>
      <View style={styles.info}><Text style={styles.infoTitle}>Une communauté qui agit</Text><Text style={styles.infoText}>Signal-Moi facilite le dialogue entre les citoyens, les collectivités, les services compétents et les organisations partenaires. Chaque signalement utile contribue à mieux identifier les besoins du terrain.</Text><Button title="Découvrir la plateforme" onPress={() => setScreen('auth')} /></View>
    </ScrollView>;
  }

  function renderHome() {
    const first = user?.prenom || dashboard?.user?.prenom || 'citoyen';
    const slide = homeSlides[slideIndex] || null;
    const weatherCurrent = weather?.current;
    return <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.green} />}>
      <ImageBackground source={slide?.uri ? { uri: slide.uri } : require('./assets/home-hero.png')} style={styles.homeCarousel} imageStyle={styles.homeCarouselImage}>
        <View style={styles.homeCarouselOverlay}><Text style={styles.eyebrow}>SIGNAL-MOI · SÉDHIOU</Text><Text style={styles.homeCarouselTitle}>{slide?.title || homePage?.heroText || 'La voix des communautés, au service de l’action locale.'}</Text><Text style={styles.homeCarouselText}>{slide?.text || homePage?.content || 'Signalez, participez, suivez les actions et contribuez à améliorer votre cadre de vie.'}</Text><View style={styles.carouselDots}>{(homeSlides.length ? homeSlides : [{key:'a'},{key:'b'},{key:'c'}]).slice(0,5).map((item,index)=><Pressable key={item.key || index} onPress={()=>setSlideIndex(index % Math.max(homeSlides.length,1))} style={[styles.carouselDot,(index===slideIndex)&&styles.carouselDotActive]} />)}</View></View>
      </ImageBackground>
      <View style={styles.hero}>
        <View style={styles.heroTop}><View><Text style={styles.eyebrow}>SIGNAL-MOI · SÉDHIOU</Text><Text style={styles.heroGreeting}>{greeting}, {first}</Text><Text style={styles.heroSub}>Votre voix peut améliorer votre quartier.</Text></View>
          <View style={styles.heroMark}><Ionicons name="megaphone" size={24} color={C.greenDark} /></View></View>
        <View style={styles.heroActions}>
          <Pressable style={styles.heroAction} onPress={() => { setReportMode('citoyen'); setTab('report'); }}><Ionicons name="alert-circle" size={21} color={C.white} /><Text style={styles.heroActionText}>Signaler un problème</Text></Pressable>
          <Pressable style={styles.heroActionAlt} onPress={() => { setReportMode('vert'); setTab('report'); }}><Ionicons name="leaf" size={19} color={C.greenDark} /><Text style={styles.heroActionAltText}>Alerte environnementale</Text></Pressable><Pressable style={[styles.heroAction, { backgroundColor: C.red }]} onPress={() => setScreen("live")}><Ionicons name="radio" size={20} color={C.white} /><Text style={styles.heroActionText}>Lancer un direct</Text></Pressable>
        </View>
      </View>
      <View style={styles.statsRow}>
        <View style={styles.statCard}><Text style={styles.statValue}>{reports.length}</Text><Text style={styles.statLabel}>Signalements</Text></View>
        <View style={styles.statCard}><Text style={styles.statValue}>{environmentReports.length}</Text><Text style={styles.statLabel}>Alertes Vert</Text></View>
        <View style={styles.statCard}><Text style={styles.statValue}>{notifications.filter(n => !n.est_lu).length}</Text><Text style={styles.statLabel}>Notifications</Text></View>
      </View>
      <View style={styles.weatherCard}><View style={styles.weatherHead}><View style={styles.weatherIcon}><Ionicons name="partly-sunny" size={23} color={C.orange} /></View><View style={{ flex: 1 }}><Text style={styles.weatherTitle}>Météo de votre secteur</Text><Text style={styles.weatherSub}>{weatherCurrent ? `${Math.round(weatherCurrent.temperature_2m)}°C · Vent ${Math.round(weatherCurrent.wind_speed_10m)} km/h · Humidité ${weatherCurrent.relative_humidity_2m}%` : 'Prévisions et vigilance locale'}</Text></View></View><Text style={styles.weatherHint}>Vérifiez les prévisions locales et programmez des notifications sur ce téléphone. Relancez la vérification pour actualiser les prochaines heures.</Text><View style={styles.weatherActions}><Button title="Vérifier les alertes météo" icon="notifications-outline" onPress={enableWeatherAlerts} loading={weatherBusy} /><Pressable onPress={refreshWeather} style={styles.weatherRefresh}><Ionicons name="refresh" size={19} color={C.green} /></Pressable></View></View>
      {weatherAlertsEnabled ? <View style={styles.stepCard}><Text style={styles.stepNumber}>VIGILANCE CLIMATIQUE · {climateCommune || user?.ville || 'COMMUNE ABONNÉE'}</Text>{climateAlerts.length ? climateAlerts.slice(0, 3).map(item => <View key={item.key} style={{ paddingTop: 7 }}><Text style={styles.cardTitle}>{item.title || 'Alerte climatique'}</Text><Text style={styles.cardSub}>{item.message || 'Phénomène à surveiller'} · {formatDate(item.date)}</Text></View>) : <Text style={styles.cardSub}>Aucun seuil de vigilance détecté pour le moment. Votre abonnement est actif.</Text>}</View> : null}
       <SectionTitle title="Accès rapides" />
      <View style={styles.quickGrid}>
        <Quick icon="time-outline" title="Mes suivis" subtitle="État des dossiers" onPress={() => setTab('tracking')} />
        <Quick icon="leaf-outline" title="Signal-Moi Vert" subtitle="Protéger le territoire" onPress={() => setTab('vert')} />
        <Quick icon="calendar-outline" title="Campagnes" subtitle="Agir ensemble" onPress={() => setScreen('campaigns')} />
        <Quick icon="notifications-outline" title="Notifications" subtitle="Vos actualités" onPress={openNotifications} />
        <Quick icon="chatbubbles-outline" title="SUPERMAN" subtitle="Votre assistant" onPress={() => setTab('superman')} />
        <Quick icon="megaphone-outline" title="Plaidoyers" subtitle="Soutenir une cause" onPress={() => setScreen('plaidoyers')} />
      </View>
      <SectionTitle title="Mes dernières actions" action="Tout voir" onAction={() => setTab('tracking')} />
      {[...reports.slice(0, 2), ...environmentReports.slice(0, 2)].slice(0, 3).map((item, i) => <ReportCard key={item.id || i} item={item} environmental={!!item.category} />)}
      {!reports.length && !environmentReports.length ? <Empty title="Bienvenue sur Signal-Moi" text="Vos signalements et alertes apparaîtront ici dès votre première contribution." /> : null}
      <SectionTitle title="Campagnes communautaires" action="Voir tout" onAction={() => setScreen('campaigns')} />
      {campaigns.slice(0, 3).map(c => <View style={styles.campaignCard} key={c.id}><Text style={styles.campaignTag}>INITIATIVE LOCALE</Text><Text style={styles.cardTitle}>{c.titre}</Text><Text style={styles.cardSub}>{c.lieu || 'Sédhiou'} · {formatDate(c.date_debut)}</Text></View>)}
      <SectionTitle title="Plaidoyers citoyens" action="Découvrir" onAction={() => setScreen('plaidoyers')} />
      {plaidoyers.slice(0, 2).map(item => <View key={item.id} style={styles.campaignCard}><Text style={styles.campaignTag}>ENGAGEMENT CITOYEN</Text><Text style={styles.cardTitle}>{item.titre}</Text><Text style={styles.cardSub}>{item.description || item.contenu || ''}</Text><Text style={styles.dateText}>{item.nombre_signatures_total || 0} signature(s)</Text><Button title={signedPlaidoyerIds.includes(String(item.id)) ? 'Déjà signé' : 'Signer ce plaidoyer'} secondary onPress={() => signPlaidoyer(item)} disabled={signedPlaidoyerIds.includes(String(item.id))} /></View>)}
    </ScrollView>;
  }

  function renderReport() {
    return <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.pageTitle}>Faire un signalement</Text>
      <Text style={styles.pageSub}>Décrivez une situation. Les équipes concernées pourront la traiter et vous tenir informé.</Text>
      <View style={styles.segment}><Pressable onPress={() => setReportMode('citoyen')} style={[styles.segmentItem, reportMode === 'citoyen' && styles.segmentActive]}><Text style={[styles.segmentText, reportMode === 'citoyen' && styles.segmentTextActive]}>Citoyenneté</Text></Pressable><Pressable onPress={() => { setReportMode('vert'); setPhoto(null); }} style={[styles.segmentItem, reportMode === 'vert' && styles.segmentActive]}><Text style={[styles.segmentText, reportMode === 'vert' && styles.segmentTextActive]}>Environnement</Text></Pressable></View>
      {reportMode === 'vert' ? <>
        <Text style={styles.fieldLabel}>Domaine environnemental</Text>
        <View style={styles.categoryGrid}>{CATEGORIES.map(c => <Pressable key={c.id} onPress={() => setEnvironmentCategory(c.id)} style={[styles.categoryChip, environmentCategory === c.id && styles.categoryChipActive]}><Ionicons name={c.icon} size={17} color={environmentCategory === c.id ? C.white : C.green} /><Text style={[styles.categoryText, environmentCategory === c.id && { color: C.white }]}>{c.label}</Text></Pressable>)}</View>
        <Field label="Commune *" value={commune} onChangeText={setCommune} placeholder="Ex. Sédhiou" />
        <Field label="Quartier / localité" value={locality} onChangeText={setLocality} placeholder="Ex. Moricounda" />
      </> : <>
        <Text style={styles.fieldLabel}>Type de préoccupation</Text>
        <View style={styles.categoryGrid}>{INCIDENTS.map(c => <Pressable key={c} onPress={() => setReportType(c)} style={[styles.categoryChip, reportType === c && styles.categoryChipActive]}><Text style={[styles.categoryText, reportType === c && { color: C.white }]}>{c}</Text></Pressable>)}</View>
        <Field label="Quartier / lieu concerné" value={locality} onChangeText={setLocality} placeholder="Ex. Marché central, Moricounda..." />
      </>}
      <Field label="Titre *" value={reportTitle} onChangeText={setReportTitle} placeholder="Résumez le problème en quelques mots" />
      <Field label="Description *" value={reportDescription} onChangeText={setReportDescription} placeholder="Que se passe-t-il ? Depuis quand ? Qui est concerné ?" multiline />
      <View style={styles.attachRow}>
        {reportMode === 'citoyen' ? <Pressable style={styles.attachButton} onPress={pickPhoto}><Ionicons name="camera-outline" size={20} color={C.green} /><Text style={styles.attachText}>{photo ? 'Preuve sélectionnée' : 'Ajouter photo / vidéo'}</Text></Pressable> : null}
        <Pressable style={styles.attachButton} onPress={locate}><Ionicons name="location-outline" size={20} color={C.green} /><Text style={styles.attachText}>{coords ? 'GPS ajouté' : 'Ajouter GPS'}</Text></Pressable>
      </View>
      {photo ? <View style={styles.fileInfo}><Ionicons name="attach" size={16} color={C.green} /><Text style={styles.fileName}>{photo.fileName || 'Fichier sélectionné'}</Text><Pressable onPress={() => setPhoto(null)}><Ionicons name="close-circle" size={18} color={C.red} /></Pressable></View> : null}
      {coords ? <Text style={styles.gpsInfo}>Position : {coords.latitude.toFixed(5)}, {coords.longitude.toFixed(5)}</Text> : null}
      {reportMode === 'citoyen' ? <Pressable onPress={() => setAnonymous(!anonymous)} style={styles.checkRow}><Ionicons name={anonymous ? 'checkbox' : 'square-outline'} size={20} color={C.green} /><Text style={styles.checkText}>Envoyer ce signalement de manière anonyme</Text></Pressable> : null}
      {reportMode === "citoyen" ? <Button title="Lancer un direct" icon="radio" onPress={() => setScreen("live")} /> : null}<Button title="Transmettre le signalement" icon="send-outline" onPress={submitReport} loading={busy} />
      <Text style={styles.privacyNote}>Votre position GPS reste facultative. Elle n’est jointe que si vous l’autorisez.</Text>
    </ScrollView>;
  }

  function renderTracking() {
    const combined = [
      ...reports.map(r => ({ ...r, _environmental: false })),
      ...environmentReports.map(r => ({ ...r, titre: r.title, type: r.category, statut: r.status, localisation: [r.locality, r.commune].filter(Boolean).join(', '), date_signalement: r.created_at, _environmental: true }))
    ].sort((a, b) => new Date(b.date_signalement || b.created_at || 0) - new Date(a.date_signalement || a.created_at || 0));
    return <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.green} />}>
      <Text style={styles.pageTitle}>Mes suivis</Text><Text style={styles.pageSub}>Retrouvez vos signalements et consultez leur état d’avancement.</Text>
      {pending.length ? <View style={styles.pendingBox}><Text style={styles.pendingTitle}>{pending.length} brouillon(s) à transmettre</Text><Text style={styles.cardSub}>Conservés sur cet appareil après un problème de connexion.</Text>{pending.map((p, i) => <View key={i} style={styles.pendingRow}><Text style={styles.pendingText}>{p.title}</Text><Pressable onPress={() => retryDraft(p, i)}><Text style={styles.sectionAction}>Réessayer</Text></Pressable></View>)}</View> : null}
      {combined.length ? combined.map((r, i) => <ReportCard key={r.id || i} item={r} environmental={r._environmental} />) : <Empty title="Aucun dossier pour le moment" text="Lorsque vous envoyez un signalement, son suivi apparaît ici." />}
    </ScrollView>;
  }

  function renderVert() {
    return <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.green} />}>
      <View style={styles.vertHero}><Ionicons name="leaf" size={28} color={C.white} /><Text style={styles.vertTitle}>Signal-Moi Vert</Text><Text style={styles.vertSub}>Observer, documenter et protéger notre environnement.</Text><Button title="Signaler une atteinte" onPress={() => { setReportMode('vert'); setTab('report'); }} secondary /></View>
      <SectionTitle title="Domaines d’observation" />
      <View style={styles.quickGrid}>{CATEGORIES.map(c => <Quick key={c.id} icon={c.icon} title={c.label} subtitle="Observer et documenter" onPress={() => { setEnvironmentCategory(c.id); setReportMode('vert'); setTab('report'); }} />)}</View>
      <SectionTitle title="Mes alertes environnementales" />
      {environmentReports.length ? environmentReports.map(r => <ReportCard key={r.id} item={{ ...r, titre: r.title, statut: r.status, type: r.category, localisation: [r.locality, r.commune].filter(Boolean).join(', '), date_signalement: r.created_at }} environmental />) : <Empty title="Pas encore d’alerte" text="Contribuez à la veille environnementale de votre commune." />}
    </ScrollView>;
  }

  async function toggleCollaboratorFollow(item) {
    const caseId = String(item.id);
    const following = collabFollowed.some(entry => String(entry.case_id || entry.signalement_id || entry.id) === caseId);
    setBusy(true);
    try {
      await api(following ? `/collaborator/follow/${encodeURIComponent(caseId)}` : '/collaborator/follow', following
        ? { method: 'DELETE' }
        : { method: 'POST', body: { caseId } });
      const result = await api('/collaborator/followed');
      setCollabFollowed(Array.isArray(result) ? result : result.items || []);
      Alert.alert(following ? 'Suivi retiré' : 'Dossier suivi', following ? 'Ce dossier ne figure plus dans vos suivis.' : 'Vous recevrez les mises à jour de ce dossier.');
    } catch (e) { Alert.alert('Action impossible', e.message); }
    finally { setBusy(false); }
  }

  async function createCollaboratorCampaign() {
    const form = collabCampaignForm;
    if (!form.titre.trim() || !form.dateDebut || !form.dateFin || !form.lieu.trim()) {
      Alert.alert('Informations manquantes', 'Renseignez le titre, les dates et le lieu de la campagne.');
      return;
    }
    setBusy(true);
    try {
      const payload = new FormData();
      Object.entries(form).forEach(([key, value]) => {
        if (value !== undefined && value !== null && String(value).trim() !== '') payload.append(key, String(value));
      });
      await api('/collaborator/campaigns', { method: 'POST', body: payload });
      setCollabCampaignForm({ titre: '', description: '', type: 'sensibilisation', dateDebut: '', dateFin: '', lieu: '', capaciteMax: '100' });
      setCollabCampaignFormVisible(false);
      await loadData();
      Alert.alert('Campagne créée', 'Votre campagne a été publiée.');
    } catch (e) { Alert.alert('Création impossible', e.message); }
    finally { setBusy(false); }
  }

  async function saveAdminUser() {
    const form = adminForm;
    if (!form.prenom.trim() || !form.nom.trim() || !form.email.trim() || !form.telephone.trim() || (!form.id && !form.password)) {
      Alert.alert('Informations manquantes', 'Renseignez le prénom, le nom, l’e-mail, le téléphone et le mot de passe pour un nouveau compte.');
      return;
    }
    setAdminFormBusy(true);
    try {
      if (form.id) {
        const { id, password, ...payload } = form;
        await api(`/admin/users/${encodeURIComponent(id)}`, { method: 'PUT', body: payload });
      } else {
        await api('/admin/users', { method: 'POST', body: form });
      }
      setAdminFormVisible(false);
      setAdminForm({ id: null, prenom: '', nom: '', email: '', telephone: '', ville: 'Sédhiou', quartier: '', role: 'citoyen', password: '', is_active: true });
      await loadData();
      Alert.alert('Compte enregistré', 'Les informations du compte ont été mises à jour.');
    } catch (e) { Alert.alert('Enregistrement impossible', e.message); }
    finally { setAdminFormBusy(false); }
  }

  async function toggleAdminUserActive(item) {
    setAdminFormBusy(true);
    try {
      if (item.is_active === false) await api(`/admin/users/${encodeURIComponent(item.id)}`, { method: 'PUT', body: { is_active: true } });
      else await api(`/admin/users/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
      await loadData();
    } catch (e) { Alert.alert('Modification impossible', e.message); }
    finally { setAdminFormBusy(false); }
  }

  async function updateEnvironmentalStatus(item, status) {
    setBusy(true);
    try {
      await api(`/environmental/reports/${encodeURIComponent(item.id)}/status`, {
        method: 'PATCH', body: { status, comment: 'Mise à jour depuis l’application mobile Signal-Moi.' }
      });
      await loadData();
      Alert.alert('Alerte mise à jour', `Le statut est maintenant « ${statusLabel(status)} ».`);
    } catch (e) {
      Alert.alert('Mise à jour impossible', e.message || 'Vérifiez les droits de votre compte et sa commune d’affectation.');
    } finally { setBusy(false); }
  }

  function showEnvironmentalStatusOptions(item) {
    Alert.alert('Faire évoluer cette alerte', item.title || 'Choisissez un statut', [
      { text: 'En vérification', onPress: () => updateEnvironmentalStatus(item, 'en_verification') },
      { text: 'Confirmée', onPress: () => updateEnvironmentalStatus(item, 'confirme') },
      { text: 'Transmise', onPress: () => updateEnvironmentalStatus(item, 'transmis') },
      { text: 'En cours', onPress: () => updateEnvironmentalStatus(item, 'en_cours') },
      { text: 'Résolue', onPress: () => updateEnvironmentalStatus(item, 'resolu') },
      { text: 'Rejetée', style: 'destructive', onPress: () => updateEnvironmentalStatus(item, 'rejete') },
      { text: 'Annuler', style: 'cancel' }
    ]);
  }

  async function takePoliceCase(item) {
    setBusy(true);
    try {
      await api(`/law-enforcement/case/${encodeURIComponent(item.id)}/take-action`, { method: 'POST', body: {} });
      Alert.alert('Dossier pris en charge', 'Le signalement est maintenant en cours de traitement.');
      await loadData();
    } catch (e) { Alert.alert('Prise en charge impossible', e.message); }
    finally { setBusy(false); }
  }

  async function updatePoliceCaseStatus(item, statut) {
    setBusy(true);
    try {
      await api(`/law-enforcement/case/${encodeURIComponent(item.id)}/status`, { method: 'PUT', body: { statut } });
      await loadData();
    } catch (e) { Alert.alert('Mise à jour impossible', e.message); }
    finally { setBusy(false); }
  }

  function showPoliceStatusOptions(item) {
    Alert.alert('Mettre à jour le dossier', item.titre || 'Choisissez le nouvel état', [
      { text: 'En cours', onPress: () => updatePoliceCaseStatus(item, 'en_cours') },
      { text: 'Sur place', onPress: () => updatePoliceCaseStatus(item, 'sur_place') },
      { text: 'Intervention terminée', onPress: () => updatePoliceCaseStatus(item, 'intervention_terminee') },
      { text: 'Fausse alerte', style: 'destructive', onPress: () => updatePoliceCaseStatus(item, 'fausse_alerte') },
      { text: 'Annuler', style: 'cancel' }
    ]);
  }

  function renderPoliceHome() {
    const stats = policeDashboard?.stats || {};
    const alerts = policeDashboard?.alerts || policeAlerts;
    return <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.green} />}>
      <View style={styles.hero}><Text style={styles.eyebrow}>ESPACE POLICE / GENDARMERIE</Text><Text style={styles.heroGreeting}>Centre d’intervention</Text><Text style={styles.heroSub}>Consultez les alertes accessibles à votre service et suivez les interventions.</Text></View>
      <View style={styles.statsRow}>
        <View style={styles.statCard}><Text style={styles.statValue}>{stats.totalAlerts ?? policeAlerts.length}</Text><Text style={styles.statLabel}>Alertes</Text></View>
        <View style={styles.statCard}><Text style={styles.statValue}>{stats.highPriority ?? policeAlerts.filter(a => a.urgency === 'high').length}</Text><Text style={styles.statLabel}>Prioritaires</Text></View>
        <View style={styles.statCard}><Text style={styles.statValue}>{stats.inProgress ?? policeAlerts.filter(a => a.statut === 'en_cours').length}</Text><Text style={styles.statLabel}>En cours</Text></View>
      </View>
      <SectionTitle title="Alertes récentes" action="Tout voir" onAction={() => setTab('police-alerts')} />
      {alerts.slice(0, 5).map((item, i) => <View key={item.id || i} style={styles.reportCard}><Text style={styles.cardTitle}>{item.titre || 'Signalement'}</Text><Text style={styles.cardSub}>{item.type || 'Préoccupation'} · {item.statut || 'nouveau'}</Text><Text style={styles.dateText}>{item.localisation || ''} · {formatDate(item.createdAt)}</Text></View>)}
      {!alerts.length ? <Empty title="Aucune alerte accessible" text="Les nouveaux dossiers de votre zone apparaîtront ici." /> : null}
    </ScrollView>;
  }

  function renderPoliceAlerts() {
    return <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.green} />}>
      <Text style={styles.pageTitle}>Alertes et interventions</Text><Text style={styles.pageSub}>{policeAlerts.length} dossier(s) accessible(s) à votre service.</Text>
      {policeAlerts.length ? policeAlerts.map((item, i) => <View key={item.id || i} style={styles.reportCard}>
        <View style={styles.reportTop}><View style={styles.reportIcon}><Ionicons name="shield-checkmark-outline" size={19} color={C.orange} /></View><View style={{ flex: 1 }}><Text style={styles.cardTitle}>{item.titre || 'Signalement'}</Text><Text style={styles.cardSub}>{item.type || 'Préoccupation'} · {item.localisation || 'Lieu non précisé'}</Text></View><View style={styles.statusPill}><Text style={styles.statusText}>{statusLabel(item.statut)}</Text></View></View>
        <Text style={styles.cardSub}>{item.description || ''}</Text>
        <Text style={styles.dateText}>{formatDate(item.createdAt)} · {item.reporter?.prenom || ''} {item.reporter?.nom || ''}</Text>
        {item.statut === 'nouveau' ? <Button title="Prendre en charge" icon="hand-left-outline" onPress={() => takePoliceCase(item)} loading={busy} /> : <Button title="Mettre à jour le statut" secondary onPress={() => showPoliceStatusOptions(item)} loading={busy} />}
      </View>) : <Empty title="Aucune alerte" text="Aucun dossier ne nécessite actuellement une intervention dans votre périmètre." />}
    </ScrollView>;
  }

  function renderPoliceStats() {
    const totals = policeStats?.totals || {};
    return <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.green} />}>
      <Text style={styles.pageTitle}>Statistiques opérationnelles</Text><Text style={styles.pageSub}>Données limitées aux dossiers accessibles à votre service.</Text>
      <View style={styles.statsRow}>
        <View style={styles.statCard}><Text style={styles.statValue}>{totals.signalements ?? policeAlerts.length}</Text><Text style={styles.statLabel}>Total</Text></View>
        <View style={styles.statCard}><Text style={styles.statValue}>{totals.nouveaux ?? 0}</Text><Text style={styles.statLabel}>Nouveaux</Text></View>
        <View style={styles.statCard}><Text style={styles.statValue}>{totals.traites ?? 0}</Text><Text style={styles.statLabel}>Traités</Text></View>
      </View>
      {Object.entries(policeStats?.byStatus || {}).map(([name, count]) => <View key={name} style={styles.settingsRow}><Text style={styles.settingsText}>{statusLabel(name)}</Text><Text style={styles.cardTitle}>{count}</Text></View>)}
    </ScrollView>;
  }

  function renderCollaboratorHome() {
    const stats = collabDashboard?.stats || {};
    return <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.green} />}>
      <View style={styles.hero}><Text style={styles.eyebrow}>ESPACE PARTENAIRE</Text><Text style={styles.heroGreeting}>Espace collaborateur</Text><Text style={styles.heroSub}>Suivez les dossiers relevant de vos domaines et vos campagnes communautaires.</Text></View>
      <View style={styles.statsRow}>
        <View style={styles.statCard}><Text style={styles.statValue}>{stats.totalSignalements ?? collabReports.length}</Text><Text style={styles.statLabel}>Dossiers</Text></View>
        <View style={styles.statCard}><Text style={styles.statValue}>{stats.totalCampaigns ?? campaigns.length}</Text><Text style={styles.statLabel}>Campagnes</Text></View>
        <View style={styles.statCard}><Text style={styles.statValue}>{stats.pendingNotifications ?? notifications.length}</Text><Text style={styles.statLabel}>Notifications</Text></View>
      </View>
      <View style={styles.quickGrid}>
        <Quick icon="folder-open-outline" title="Dossiers attribués" subtitle="Voir les signalements" onPress={() => setTab('collab-cases')} />
        <Quick icon="calendar-outline" title="Mes campagnes" subtitle="Initiatives publiées" onPress={() => setTab('collab-campaigns')} />
        <Quick icon="notifications-outline" title="Notifications" subtitle="Activité récente" onPress={openNotifications} />
      </View>
      <SectionTitle title="Dossiers récents" action="Tout voir" onAction={() => setTab('collab-cases')} />
      {collabReports.slice(0, 4).map((item, i) => <View key={item.id || i} style={styles.reportCard}><Text style={styles.cardTitle}>{item.titre || 'Signalement'}</Text><Text style={styles.cardSub}>{item.type || ''} · {item.localisation || ''}</Text><Text style={styles.dateText}>{formatDate(item.createdAt)} · {statusLabel(item.statut)}</Text></View>)}
      {!collabReports.length ? <Empty title="Aucun dossier attribué" text="Les signalements correspondant à vos catégories apparaîtront ici." /> : null}
    </ScrollView>;
  }

  function renderCollaboratorCases() {
    return <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.green} />}>
      <Text style={styles.pageTitle}>Dossiers attribués</Text><Text style={styles.pageSub}>{collabReports.length} signalement(s) correspondant à vos domaines.</Text>
      {collabReports.length ? collabReports.map((item, i) => {
        const following = collabFollowed.some(entry => String(entry.case_id || entry.signalement_id || entry.id) === String(item.id));
        return <View key={item.id || i} style={styles.reportCard}>
          <Text style={styles.cardTitle}>{item.titre || 'Signalement'}</Text><Text style={styles.cardSub}>{item.type || ''} · {item.localisation || 'Lieu non précisé'}</Text>
          <Text style={styles.cardSub}>{item.description || ''}</Text><Text style={styles.dateText}>{formatDate(item.createdAt)} · {statusLabel(item.statut)}</Text>
          {item.author ? <Text style={styles.dateText}>Auteur : {item.author.prenom || ''} {item.author.nom || ''}</Text> : <Text style={styles.dateText}>Signalement anonyme</Text>}
          <Button title={following ? 'Ne plus suivre ce dossier' : 'Suivre ce dossier'} secondary={!following} onPress={()=>toggleCollaboratorFollow(item)} loading={busy} />
        </View>;
      }) : <Empty title="Aucun dossier" text="Les dossiers relevant de vos catégories seront listés ici." />}
    </ScrollView>;
  }

  function renderCollaboratorCampaigns() {
    return <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.green} />}>
      <Text style={styles.pageTitle}>Campagnes de votre structure</Text><Text style={styles.pageSub}>{campaigns.length} campagne(s) créée(s).</Text>
      <Button title={collabCampaignFormVisible ? 'Fermer le formulaire' : 'Créer une campagne'} icon="add-circle-outline" onPress={()=>setCollabCampaignFormVisible(v=>!v)} />
      {collabCampaignFormVisible ? <View style={styles.profileCard}>
        <Text style={styles.cardTitle}>Nouvelle campagne communautaire</Text>
        <Field label="Titre *" value={collabCampaignForm.titre} onChangeText={v=>setCollabCampaignForm(x=>({...x,titre:v}))} placeholder="Titre de l’initiative" />
        <Field label="Description" value={collabCampaignForm.description} onChangeText={v=>setCollabCampaignForm(x=>({...x,description:v}))} placeholder="Présentez l’activité" multiline />
        <Text style={styles.fieldLabel}>Type de campagne</Text>
        <View style={styles.categoryGrid}>{['formation','activite','sensibilisation','marche','conference','autre'].map(type=><Pressable key={type} onPress={()=>setCollabCampaignForm(x=>({...x,type}))} style={[styles.categoryChip,collabCampaignForm.type===type&&styles.categoryChipActive]}><Text style={[styles.categoryText,collabCampaignForm.type===type&&{color:C.white}]}>{type}</Text></Pressable>)}</View>
        <Field label="Date de début (AAAA-MM-JJ) *" value={collabCampaignForm.dateDebut} onChangeText={v=>setCollabCampaignForm(x=>({...x,dateDebut:v}))} placeholder="2026-12-15" />
        <Field label="Date de fin (AAAA-MM-JJ) *" value={collabCampaignForm.dateFin} onChangeText={v=>setCollabCampaignForm(x=>({...x,dateFin:v}))} placeholder="2026-12-16" />
        <Field label="Lieu *" value={collabCampaignForm.lieu} onChangeText={v=>setCollabCampaignForm(x=>({...x,lieu:v}))} placeholder="Commune / quartier" />
        <Field label="Capacité maximale" value={collabCampaignForm.capaciteMax} onChangeText={v=>setCollabCampaignForm(x=>({...x,capaciteMax:v}))} placeholder="100" keyboardType="number-pad" />
        <Button title="Publier la campagne" onPress={createCollaboratorCampaign} loading={busy} />
      </View> : null}
      {campaigns.length ? campaigns.map((item, i) => <View key={item.id || i} style={styles.campaignCard}><Text style={styles.campaignTag}>{item.type || 'INITIATIVE'}</Text><Text style={styles.cardTitle}>{item.titre}</Text><Text style={styles.cardSub}>{item.description || ''}</Text><Text style={styles.dateText}>{item.lieu || 'Lieu non précisé'} · {formatDate(item.dateDebut || item.date_debut)}</Text></View>) : <Empty title="Aucune campagne" text="Vos campagnes publiées apparaîtront ici." />}
    </ScrollView>;
  }

  function renderCollaboratorStats() {
    const totals = collabStats?.totals || collabStats?.stats || collabDashboard?.stats || {};
    return <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.green} />}>
      <Text style={styles.pageTitle}>Statistiques de votre structure</Text><Text style={styles.pageSub}>Indicateurs calculés sur les dossiers et actions accessibles à votre compte.</Text>
      <View style={styles.statsRow}>
        <View style={styles.statCard}><Text style={styles.statValue}>{totals.totalSignalements ?? collabReports.length}</Text><Text style={styles.statLabel}>Dossiers</Text></View>
        <View style={styles.statCard}><Text style={styles.statValue}>{totals.totalCampaigns ?? campaigns.length}</Text><Text style={styles.statLabel}>Campagnes</Text></View>
        <View style={styles.statCard}><Text style={styles.statValue}>{totals.pendingNotifications ?? notifications.length}</Text><Text style={styles.statLabel}>Notifications</Text></View>
      </View>
      {Object.entries(collabStats?.byStatus || collabStats?.statusDistribution || {}).map(([key,value])=><View key={key} style={styles.settingsRow}><Text style={styles.settingsText}>{statusLabel(key)}</Text><Text style={styles.cardTitle}>{value}</Text></View>)}
    </ScrollView>;
  }

  function renderAdminHome() {
    return <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.green} />}>
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>ESPACE ADMINISTRATEUR</Text>
        <Text style={styles.heroGreeting}>Supervision Signal-Moi</Text>
        <Text style={styles.heroSub}>Consultez les signalements et gérez les comptes de la plateforme.</Text>
      </View>
      <View style={styles.statsRow}>
        <View style={styles.statCard}><Text style={styles.statValue}>{adminReports.length}</Text><Text style={styles.statLabel}>Signalements</Text></View>
        <View style={styles.statCard}><Text style={styles.statValue}>{adminEnvironmentReports.length}</Text><Text style={styles.statLabel}>Alertes Vert</Text></View>
        <View style={styles.statCard}><Text style={styles.statValue}>{adminUsers.length}</Text><Text style={styles.statLabel}>Utilisateurs</Text></View>
      </View>
      <SectionTitle title="Gestion de la plateforme" />
      <View style={styles.quickGrid}>
        <Quick icon="alert-circle-outline" title="Tous les signalements" subtitle="Consulter les dossiers" onPress={() => setTab('admin-reports')} />
        <Quick icon="leaf-outline" title="Alertes Vert" subtitle="Suivi environnemental" onPress={() => setTab('admin-vert')} />
        <Quick icon="people-outline" title="Utilisateurs" subtitle="Comptes et rôles" onPress={() => setTab('admin-users')} />
        <Quick icon="calendar-outline" title="Campagnes" subtitle="Initiatives publiées" onPress={() => setScreen('campaigns')} />
        <Quick icon="notifications-outline" title="Notifications" subtitle="Activité du compte" onPress={openNotifications} />
      </View>
      <SectionTitle title="Derniers signalements" action="Tout voir" onAction={() => setTab('admin-reports')} />
      {adminReports.slice(0, 4).map((item, i) => <View key={item.id || i} style={styles.reportCard}>
        <View style={styles.reportTop}><View style={styles.reportIcon}><Ionicons name="alert-circle-outline" size={19} color={C.orange} /></View><View style={{ flex: 1 }}><Text style={styles.cardTitle}>{item.titre || 'Signalement'}</Text><Text style={styles.cardSub}>{item.localisation || 'Lieu non précisé'} · {item.author?.prenom || ''} {item.author?.nom || ''}</Text></View><View style={styles.statusPill}><Text style={styles.statusText}>{statusLabel(item.statut)}</Text></View></View>
        <Text style={styles.dateText}>{formatDate(item.createdAt)}</Text>
      </View>)}
      {!adminReports.length ? <Empty title="Aucun signalement chargé" text="Actualisez pour récupérer les dossiers depuis le serveur." /> : null}
    </ScrollView>;
  }

  function renderAdminReports() {
    return <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.green} />}>
      <Text style={styles.pageTitle}>Tous les signalements</Text>
      <Text style={styles.pageSub}>{adminReports.length} dossier(s) récupéré(s) depuis la plateforme.</Text>
      {adminReports.length ? adminReports.map((item, i) => <View key={item.id || i} style={styles.reportCard}>
        <View style={styles.reportTop}><View style={styles.reportIcon}><Ionicons name="alert-circle-outline" size={19} color={C.orange} /></View><View style={{ flex: 1 }}><Text style={styles.cardTitle}>{item.titre || 'Signalement'}</Text><Text style={styles.cardSub}>{item.localisation || 'Lieu non précisé'}</Text></View><View style={styles.statusPill}><Text style={styles.statusText}>{statusLabel(item.statut)}</Text></View></View>
        <Text style={styles.cardSub}>{item.description || 'Aucune description'}</Text>
        <Text style={styles.dateText}>{formatDate(item.createdAt)} · {item.author?.prenom || ''} {item.author?.nom || ''} · ${(item.fichiers || []).length} pièce(s)</Text>
      </View>) : <Empty title="Aucun signalement" text="Les signalements apparaîtront ici dès leur enregistrement." />}
    </ScrollView>;
  }

  function renderEnvironmentHome() {
    const active = adminEnvironmentReports.filter(item => !['resolu', 'rejete'].includes(String(item.status || '').toLowerCase())).length;
    return <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.green} />}>
      <View style={styles.vertHero}>
        <Ionicons name="leaf" size={28} color={C.white} />
        <Text style={styles.vertTitle}>Espace Signal-Moi Vert</Text>
        <Text style={styles.vertSub}>Suivi des alertes environnementales de votre périmètre d’affectation.</Text>
      </View>
      <View style={styles.statsRow}>
        <View style={styles.statCard}><Text style={styles.statValue}>{adminEnvironmentReports.length}</Text><Text style={styles.statLabel}>Alertes reçues</Text></View>
        <View style={styles.statCard}><Text style={styles.statValue}>{active}</Text><Text style={styles.statLabel}>À traiter</Text></View>
        <View style={styles.statCard}><Text style={styles.statValue}>{adminEnvironmentReports.filter(item => item.status === 'resolu').length}</Text><Text style={styles.statLabel}>Résolues</Text></View>
      </View>
      <Button title="Consulter les alertes environnementales" icon="alert-circle-outline" onPress={() => setTab(isAdminRole(user?.role) ? 'admin-vert' : 'vert-reports')} />
      <SectionTitle title="Dernières alertes reçues" action="Tout voir" onAction={() => setTab(isAdminRole(user?.role) ? 'admin-vert' : 'vert-reports')} />
      {adminEnvironmentReports.slice(0, 5).map(item => <ReportCard key={item.id} item={{ ...item, titre: item.title, statut: item.status, localisation: [item.locality, item.commune].filter(Boolean).join(' ·'), date_signalement: item.created_at }} environmental />)}
      {!adminEnvironmentReports.length ? <Empty title="Aucune alerte reçue" text="Les nouvelles alertes Vert apparaîtront ici dès leur transmission." /> : null}
    </ScrollView>;
  }

  function renderEnvironmentReports() {
    const canManage = canManageEnvironmentAlerts(user?.role);
    return <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.green} />}>
      <Text style={styles.pageTitle}>Alertes Signal-Moi Vert</Text>
      <Text style={styles.pageSub}>{adminEnvironmentReports.length} alerte(s) environnementale(s) dans votre périmètre.</Text>
      {adminEnvironmentReports.length ? adminEnvironmentReports.map(item => <View key={item.id} style={styles.reportCard}>
        <View style={styles.reportTop}>
          <View style={[styles.reportIcon, { backgroundColor: '#E8F5E8' }]}><Ionicons name="leaf-outline" size={19} color={C.green} /></View>
          <View style={{ flex: 1 }}><Text style={styles.cardTitle}>{item.title}</Text><Text style={styles.cardSub}>{item.category} · {item.locality || item.commune}</Text></View>
          <View style={styles.statusPill}><Text style={styles.statusText}>{statusLabel(item.status)}</Text></View>
        </View>
        <Text style={styles.cardSub}>{item.description || 'Aucune description'}</Text>
        <Text style={styles.dateText}>{formatDate(item.created_at)} · {item.commune || 'Commune non précisée'}</Text>
        {canManage ? <Button title="Mettre à jour le statut" secondary onPress={() => showEnvironmentalStatusOptions(item)} loading={busy} /> : null}
      </View>) : <Empty title="Aucune alerte environnementale" text="Les alertes de votre commune apparaîtront ici." />}
    </ScrollView>;
  }

  function renderAdminUsers() {
    const roles = ['citoyen', 'collaborateur', 'commissariat', 'admin', 'environnement', 'environnementaliste', 'coordinateur_vert', 'relais_vert', 'sante', 'responsable_sante', 'agent_sante', 'relais_sante'];
    return <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.green} />}>
      <Text style={styles.pageTitle}>Gestion des utilisateurs</Text>
      <Text style={styles.pageSub}>{adminUsers.length} compte(s) enregistré(s) sur la plateforme.</Text>
      <Button title={adminFormVisible ? 'Fermer le formulaire' : 'Créer un utilisateur'} icon="person-add-outline" onPress={() => { setAdminFormVisible(!adminFormVisible); setAdminForm({ id: null, prenom: '', nom: '', email: '', telephone: '', ville: 'Sédhiou', quartier: '', role: 'citoyen', password: '', is_active: true }); }} />
      {adminFormVisible ? <View style={styles.profileCard}>
        <Text style={styles.cardTitle}>{adminForm.id ? 'Modifier un compte' : 'Nouveau compte utilisateur'}</Text>
        <Field label="Prénom" value={adminForm.prenom} onChangeText={v=>setAdminForm(x=>({...x,prenom:v}))} placeholder="Prénom" />
        <Field label="Nom" value={adminForm.nom} onChangeText={v=>setAdminForm(x=>({...x,nom:v}))} placeholder="Nom" />
        <Field label="E-mail" value={adminForm.email} onChangeText={v=>setAdminForm(x=>({...x,email:v}))} placeholder="nom@exemple.com" keyboardType="email-address" />
        <Field label="Téléphone" value={adminForm.telephone} onChangeText={v=>setAdminForm(x=>({...x,telephone:v}))} placeholder="+221..." keyboardType="phone-pad" />
        <Field label="Ville / commune" value={adminForm.ville} onChangeText={v=>setAdminForm(x=>({...x,ville:v}))} placeholder="Sédhiou" />
        <Field label="Quartier / zone" value={adminForm.quartier} onChangeText={v=>setAdminForm(x=>({...x,quartier:v}))} placeholder="Quartier" />
        {!adminForm.id ? <Field label="Mot de passe provisoire" value={adminForm.password} onChangeText={v=>setAdminForm(x=>({...x,password:v}))} placeholder="Mot de passe sécurisé" secureTextEntry /> : null}
        <Text style={styles.fieldLabel}>Rôle du compte</Text>
        <View style={styles.categoryGrid}>{roles.map(role=><Pressable key={role} onPress={()=>setAdminForm(x=>({...x,role}))} style={[styles.categoryChip,adminForm.role===role&&styles.categoryChipActive]}><Text style={[styles.categoryText,adminForm.role===role&&{color:C.white}]}>{role}</Text></Pressable>)}</View>
        <Button title="Enregistrer" onPress={saveAdminUser} loading={adminFormBusy} />
      </View> : null}
      {adminUsers.length ? adminUsers.map((item, i) => <View key={item.id || i} style={styles.profileCard}>
        <View style={styles.reportTop}><View style={styles.avatar}><Text style={styles.avatarText}>{(item.prenom || item.email || 'U').charAt(0).toUpperCase()}</Text></View><View style={{ flex: 1 }}><Text style={styles.cardTitle}>{item.prenom || ''} {item.nom || ''}</Text><Text style={styles.cardSub}>{item.email}</Text></View><View style={styles.statusPill}><Text style={styles.statusText}>{item.is_active === false ? 'Désactivé' : 'Actif'}</Text></View></View>
        <Text style={styles.cardSub}>{item.telephone || 'Téléphone non renseigné'} · {item.ville || 'Ville non renseignée'}</Text>
        <Text style={styles.roleTag}>{item.role || 'citoyen'}</Text>
        <View style={styles.adminActionRow}>
          <Pressable style={styles.adminAction} onPress={()=>{setAdminForm({id:item.id,prenom:item.prenom||'',nom:item.nom||'',email:item.email||'',telephone:item.telephone||'',ville:item.ville||'',quartier:item.quartier||'',role:item.role||'citoyen',password:'',is_active:item.is_active!==false});setAdminFormVisible(true);}}><Ionicons name="create-outline" size={16} color={C.green}/><Text style={styles.adminActionText}>Modifier</Text></Pressable>
          <Pressable style={styles.adminAction} onPress={()=>toggleAdminUserActive(item)}><Ionicons name={item.is_active===false?'checkmark-circle-outline':'pause-circle-outline'} size={16} color={C.orange}/><Text style={styles.adminActionText}>{item.is_active===false?'Réactiver':'Désactiver'}</Text></Pressable>
        </View>
      </View>) : <Empty title="Aucun utilisateur" text="La liste des comptes sera affichée ici." />}
    </ScrollView>;
  }

  function renderProfile() {
    const current = user || dashboard?.user;
    return <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.pageTitle}>Mon compte</Text>
      {current ? <View style={styles.profileCard}><View style={styles.avatar}><Text style={styles.avatarText}>{(current.prenom || 'S').charAt(0).toUpperCase()}</Text></View><Text style={styles.profileName}>{current.prenom} {current.nom}</Text><Text style={styles.cardSub}>{current.email}</Text><Text style={styles.cardSub}>{current.telephone || 'Téléphone non renseigné'} · {current.ville || 'Sédhiou'}</Text><View style={styles.profileDivider} /><Text style={styles.roleTag}>{current.role || 'citoyen'}</Text></View> : <View style={styles.profileCard}><Text style={styles.cardTitle}>Connectez-vous à Signal-Moi</Text><Text style={styles.cardSub}>Accédez à vos signalements et à leur suivi.</Text><Button title="Se connecter" onPress={() => setScreen('auth')} /></View>}
      <View style={styles.settingsCard}><Text style={styles.settingsTitle}>Préférences et assistance</Text>
        <Pressable style={styles.settingsRow} onPress={enableWeatherAlerts}><Ionicons name="cloudy-outline" size={20} color={C.green} /><Text style={styles.settingsText}>Activer les alertes météo locales</Text><Ionicons name="chevron-forward" size={18} color={C.muted} /></Pressable>
        <Pressable style={styles.settingsRow} onPress={async()=>{const p=await Notifications.requestPermissionsAsync();Alert.alert(p.granted?'Notifications activées':'Autorisation refusée',p.granted?'Les alertes Signal-Moi peuvent apparaître sur ce téléphone.':'Modifiez les autorisations dans les paramètres Android.');}}><Ionicons name="notifications-outline" size={20} color={C.green} /><Text style={styles.settingsText}>Autoriser les notifications</Text><Ionicons name="chevron-forward" size={18} color={C.muted} /></Pressable>
        <Pressable style={styles.settingsRow} onPress={()=>setTab('superman')}><Ionicons name="chatbubbles-outline" size={20} color={C.green} /><Text style={styles.settingsText}>Discuter avec SUPERMAN</Text><Ionicons name="chevron-forward" size={18} color={C.muted} /></Pressable><Pressable style={styles.settingsRow} onPress={() => setScreen('notifications')}><Ionicons name="notifications-outline" size={20} color={C.green} /><Text style={styles.settingsText}>Mes notifications</Text><Ionicons name="chevron-forward" size={18} color={C.muted} /></Pressable><Pressable style={styles.settingsRow} onPress={() => Alert.alert('Confidentialité', 'La localisation GPS est facultative. Elle est utilisée si vous l’ajoutez à un signalement ou si vous activez la météo locale, uniquement pour calculer les prévisions de votre secteur.')}><Ionicons name="shield-checkmark-outline" size={20} color={C.green} /><Text style={styles.settingsText}>Confidentialité</Text><Ionicons name="chevron-forward" size={18} color={C.muted} /></Pressable><Pressable style={styles.settingsRow} onPress={() => Alert.alert('Contact Signal-Moi', 'contact@signal-moi.com\n+221 77 885 16 91')}><Ionicons name="help-circle-outline" size={20} color={C.green} /><Text style={styles.settingsText}>Aide et contact</Text><Ionicons name="chevron-forward" size={18} color={C.muted} /></Pressable></View>
      {current ? <Button title="Se déconnecter" secondary onPress={signOut} /> : null}
      <Text style={styles.version}>Signal-Moi · Application citoyenne 1.0.0</Text>
    </ScrollView>;
  }

  function renderAuth() {
    return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView contentContainerStyle={styles.authContent} keyboardShouldPersistTaps="handled">
      <Image source={require("./assets/icon.png")} style={{ width: 72, height: 72, borderRadius: 20, alignSelf: "center", marginBottom: 16 }} />
      <Text style={styles.authTitle}>{authMode === 'register' ? 'Créer mon compte' : authMode === 'forgot' ? 'Mot de passe oublié' : 'Bienvenue sur Signal-Moi'}</Text>
      <Text style={styles.authSub}>{authMode === 'register' ? 'Rejoignez la communauté citoyenne de Sédhiou.' : authMode === 'forgot' ? 'Recevez un code à 6 chiffres par e-mail pour réinitialiser votre mot de passe.' : 'Connectez-vous pour participer et suivre vos contributions.'}</Text>
      {registrationNotice && authMode === 'login' ? <View style={{ marginHorizontal: 18, marginBottom: 14, padding: 16, borderRadius: 16, backgroundColor: '#E8F7EF', borderWidth: 1, borderColor: '#A7E4C1' }}><Text style={{ color: '#075B3D', fontSize: 15, fontWeight: '900', marginBottom: 6 }}>Compte créé : vérification nécessaire</Text><Text style={{ color: '#176447', fontSize: 13, lineHeight: 19 }}>{registrationNotice}</Text><Pressable onPress={resendRegistrationVerification} disabled={busy} style={{ marginTop: 12, alignSelf: 'flex-start' }}><Text style={{ color: '#087B55', fontWeight: '900' }}>Renvoyer le lien de vérification</Text></Pressable></View> : null}
      <View style={styles.authCard}>
        {authMode === 'register' ? <>
          <Field label="Prénom *" value={authFirst} onChangeText={setAuthFirst} placeholder="Votre prénom" />
          <Field label="Nom *" value={authLast} onChangeText={setAuthLast} placeholder="Votre nom" />
        </> : null}
        <Field label="Adresse e-mail" value={email} onChangeText={value => { setEmail(value); if (registrationNotice) setRegistrationNotice(''); }} placeholder="vous@exemple.com" keyboardType="email-address" />
        {authMode === 'register' ? <>
          <Field label="Téléphone *" value={authPhone} onChangeText={setAuthPhone} placeholder="+221 ..." keyboardType="phone-pad" />
          <Field label="Ville / commune *" value={authCity} onChangeText={setAuthCity} placeholder="Sédhiou" />
          <Field label="Quartier" value={authDistrict} onChangeText={setAuthDistrict} placeholder="Votre quartier" />
          <Field label="Mot de passe *" value={password} onChangeText={setPassword} placeholder="Choisissez un mot de passe" secureTextEntry />
          <Button title="Créer mon compte" onPress={register} loading={busy} />
          <Text style={styles.privacyNote}>Un lien de vérification sera envoyé à votre adresse e-mail. Le compte ne sera actif qu’après confirmation.</Text>
        </> : authMode === 'forgot' ? <>
          <Button title="Envoyer le code par e-mail" onPress={requestPasswordCode} loading={busy} />
          <Field label="Code reçu (6 chiffres)" value={resetCode} onChangeText={setResetCode} placeholder="000000" keyboardType="number-pad" />
          <Field label="Nouveau mot de passe" value={newPassword} onChangeText={setNewPassword} placeholder="Votre nouveau mot de passe" secureTextEntry />
          <Button title="Réinitialiser le mot de passe" onPress={resetPassword} loading={busy} />
        </> : <>
          <Field label="Mot de passe" value={password} onChangeText={setPassword} placeholder="Votre mot de passe" secureTextEntry />
          <Button title="Se connecter" onPress={signIn} loading={busy} />
          <Button title="Continuer avec Google" icon="logo-google" secondary onPress={startGoogleSignIn} loading={googleBusy} />
          <Pressable onPress={() => setAuthMode('forgot')} style={styles.authLink}><Text style={styles.sectionAction}>Mot de passe oublié ?</Text></Pressable>
        </>}
      </View>
      {authMode === 'login' ? <Pressable onPress={() => setAuthMode('register')} style={styles.authLink}><Text style={styles.authFoot}>Pas encore de compte ? <Text style={{ color: C.green, fontWeight: '800' }}>Créer un compte</Text></Text></Pressable> : <Pressable onPress={() => setAuthMode('login')} style={styles.authLink}><Text style={styles.sectionAction}>Retour à la connexion</Text></Pressable>}
      <Button title="Retour" secondary onPress={() => setScreen('main')} />
    </ScrollView></KeyboardAvoidingView>;
  }

  function renderPlaidoyers() {
    return <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.pageTitle}>Plaidoyers citoyens</Text>
      <Text style={styles.pageSub}>Soutenez les initiatives et les causes portées par la communauté.</Text>
      {plaidoyers.length ? plaidoyers.map(item => <View key={item.id} style={styles.campaignCard}>
        <Text style={styles.campaignTag}>{item.categorie || 'CAUSE COMMUNAUTAIRE'}</Text>
        <Text style={styles.cardTitle}>{item.titre}</Text>
        <Text style={styles.cardSub}>{item.description || item.contenu || ''}</Text>
        <Text style={styles.dateText}>{item.nombre_signatures_total || 0} signature(s) · Objectif : {item.objectif_signatures || '—'}</Text>
        <Button title={signedPlaidoyerIds.includes(String(item.id)) ? 'Vous avez signé' : 'Signer le plaidoyer'} secondary onPress={() => signPlaidoyer(item)} disabled={signedPlaidoyerIds.includes(String(item.id))} loading={busy} />
      </View>) : <Empty title="Aucun plaidoyer publié" text="Les appels à mobilisation apparaîtront ici." />}
      <Button title="Retour à l’accueil" secondary onPress={() => setScreen('main')} />
    </ScrollView>;
  }

  function renderCampaigns() {
    return <ScrollView contentContainerStyle={styles.content}><Text style={styles.pageTitle}>Campagnes locales</Text><Text style={styles.pageSub}>Découvrez les initiatives et les actions collectives près de chez vous.</Text>{campaigns.length ? campaigns.map(c => { const registered = registeredCampaignIds.includes(String(c.id)); return <View key={c.id} style={styles.campaignCard}><Text style={styles.campaignTag}>{c.type || 'INITIATIVE'}</Text><Text style={styles.cardTitle}>{c.titre}</Text><Text style={styles.cardSub}>{c.description}</Text><Text style={styles.cardSub}>{c.lieu || 'Sédhiou'} · {formatDate(c.date_debut)}</Text><Button title={registered ? 'Se désinscrire' : 'Participer à cette campagne'} secondary={!registered} onPress={() => toggleCampaignRegistration(c)} loading={busy} /></View>; }) : <Empty title="Aucune campagne publiée" text="Les prochaines initiatives apparaîtront ici." />}<Button title="Retour à l’accueil" secondary onPress={() => setScreen('main')} /></ScrollView>;
  }

  function renderNotifications() {
    return <ScrollView contentContainerStyle={styles.content}><Text style={styles.pageTitle}>Notifications</Text>{notifications.length ? notifications.map(n => <View key={n.id} style={styles.notificationCard}><View style={styles.notificationDot} /><View style={{ flex: 1 }}><Text style={styles.cardTitle}>{n.titre || 'Information Signal-Moi'}</Text><Text style={styles.cardSub}>{n.message}</Text><Text style={styles.dateText}>{formatDate(n.created_at)}</Text></View></View>) : <Empty title="Vous êtes à jour" text="Vos notifications apparaîtront ici." />}<Button title="Retour" secondary onPress={() => setScreen('main')} /></ScrollView>;
  }

  if (!token && screen === 'auth') return <SafeAreaView style={styles.safe}><StatusBar barStyle="dark-content" backgroundColor={C.paper} />{renderAuth()}</SafeAreaView>;
  if (token && screen === 'plaidoyers') return <SafeAreaView style={styles.safe}><StatusBar barStyle="dark-content" backgroundColor={C.paper} /><View style={styles.topBar}><Pressable onPress={() => setScreen('main')}><Ionicons name="arrow-back" size={23} color={C.ink} /></Pressable><Text style={styles.topBarTitle}>Engagement citoyen</Text><View style={{ width: 24 }} /></View>{renderPlaidoyers()}</SafeAreaView>;
  if (token && screen === 'campaigns') return <SafeAreaView style={styles.safe}><StatusBar barStyle="dark-content" backgroundColor={C.paper} /><View style={styles.topBar}><Pressable onPress={() => setScreen('main')}><Ionicons name="arrow-back" size={23} color={C.ink} /></Pressable><Text style={styles.topBarTitle}>Communauté</Text><View style={{ width: 24 }} /></View>{renderCampaigns()}</SafeAreaView>;
  if (token && screen === 'live') return <LiveDirectScreen token={token} user={user} onClose={() => setScreen('main')} />;
  if (token && screen === 'notifications') return <SafeAreaView style={styles.safe}><StatusBar barStyle="dark-content" backgroundColor={C.paper} /><View style={styles.topBar}><Pressable onPress={() => setScreen('main')}><Ionicons name="arrow-back" size={23} color={C.ink} /></Pressable><Text style={styles.topBarTitle}>Activité</Text><View style={{ width: 24 }} /></View>{renderNotifications()}</SafeAreaView>;

  const isAdmin = isAdminRole(user?.role);
  const isPolice = isPoliceRole(user?.role);
  const isCollaborator = isCollaboratorRole(user?.role);
  const isEnvironment = isEnvironmentRole(user?.role);
  const visibleTabs = isAdmin ? ADMIN_TABS : isPolice ? POLICE_TABS : isCollaborator ? COLLAB_TABS : isEnvironment ? ENVIRONMENT_TABS : TABS;
  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
    <StatusBar barStyle="dark-content" backgroundColor={C.paper} />
    <View style={styles.topBar}><View style={styles.brand}><Image source={require("./assets/icon.png")} style={{ width: 38, height: 38, borderRadius: 12 }} /><View><Text style={styles.brandName}>Signal-Moi</Text><Text style={styles.brandPlace}>SÉDHIOU · SÉNÉGAL</Text></View></View>
      <Pressable style={styles.topBell} onPress={() => token ? openNotifications() : setScreen('auth')}><Ionicons name="notifications-outline" size={22} color={C.ink} />{notifications.some(n => !n.est_lu) ? <View style={styles.badgeDot} /> : null}</Pressable>
    </View>
    {error ? <Pressable onPress={refresh} style={styles.errorBanner}><Text style={styles.errorText}>{error} · Réessayer</Text></Pressable> : null}
    {!token && tab === 'vert' ? renderVert() : !token ? renderPublicHome() : isAdmin ? tab === 'admin-reports' ? renderAdminReports() : tab === 'admin-vert' ? renderEnvironmentReports() : tab === 'admin-users' ? renderAdminUsers() : tab === 'superman' ? renderSuperman() : tab === 'profile' ? renderProfile() : renderAdminHome() : isEnvironment ? tab === 'vert-reports' ? renderEnvironmentReports() : tab === 'superman' ? renderSuperman() : tab === 'profile' ? renderProfile() : renderEnvironmentHome() : isPolice ? tab === 'police-alerts' ? renderPoliceAlerts() : tab === 'police-stats' ? renderPoliceStats() : tab === 'superman' ? renderSuperman() : tab === 'profile' ? renderProfile() : renderPoliceHome() : isCollaborator ? tab === 'collab-cases' ? renderCollaboratorCases() : tab === 'collab-campaigns' ? renderCollaboratorCampaigns() : tab === 'collab-stats' ? renderCollaboratorStats() : tab === 'superman' ? renderSuperman() : tab === 'profile' ? renderProfile() : renderCollaboratorHome() : tab === 'home' ? renderHome() : tab === 'report' ? renderReport() : tab === 'tracking' ? renderTracking() : tab === 'vert' ? renderVert() : tab === 'superman' ? renderSuperman() : renderProfile()}
    <View style={styles.tabBar}>{visibleTabs.map(item => <Pressable key={item.id} onPress={() => { if (item.id !== 'home' && !token) { setScreen('auth'); return; } setTab(item.id); }} style={styles.tabItem}><Ionicons name={item.icon} size={22} color={tab === item.id ? C.green : '#8A9991'} /><Text style={[styles.tabLabel, tab === item.id && styles.tabLabelActive]}>{item.label}</Text>{tab === item.id ? <View style={styles.tabIndicator} /> : null}</Pressable>)}</View>
  </SafeAreaView>;
}

function Quick({ icon, title, subtitle, onPress }) {
  return <Pressable onPress={onPress} style={styles.quickCard}><View style={styles.quickIcon}><Ionicons name={icon} size={20} color={C.green} /></View><Text style={styles.quickTitle}>{title}</Text><Text style={styles.quickSub}>{subtitle}</Text></Pressable>;
}
function ReportCard({ item, environmental }) {
  const status = item.statut || item.status;
  return <View style={styles.reportCard}><View style={styles.reportTop}><View style={[styles.reportIcon, environmental && { backgroundColor: '#E8F5E8' }]}><Ionicons name={environmental ? 'leaf-outline' : 'alert-circle-outline'} size={19} color={environmental ? C.green : C.orange} /></View><View style={{ flex: 1 }}><Text style={styles.cardTitle} numberOfLines={2}>{item.titre || item.title || 'Signalement'}</Text><Text style={styles.cardSub}>{item.localisation || item.locality || item.commune || item.type}</Text></View><View style={styles.statusPill}><Text style={styles.statusText}>{statusLabel(status)}</Text></View></View><View style={styles.reportFooter}><Text style={styles.dateText}>{formatDate(item.date_signalement || item.created_at)}</Text><Text style={styles.reportType}>{environmental ? 'ENVIRONNEMENT' : 'CITOYEN'}</Text></View></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.paper },
  content: { padding: 18, paddingBottom: 34, gap: 14 },
  topBar: { height: 62, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
  brandName: { fontSize: 18, fontWeight: '900', color: C.ink, letterSpacing: -0.4 },
  brandPlace: { fontSize: 9, fontWeight: '800', letterSpacing: 1.1, color: C.muted, marginTop: 1 },
  topBell: { width: 42, height: 42, borderRadius: 14, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', ...shadow },
  badgeDot: { position: 'absolute', top: 8, right: 9, width: 7, height: 7, borderRadius: 4, backgroundColor: C.red },
  homeCarousel: { height: 285, borderRadius: 25, overflow: 'hidden', marginBottom: 2, backgroundColor: C.greenDark },
  homeCarouselImage: { borderRadius: 25 },
  homeCarouselOverlay: { flex: 1, justifyContent: 'flex-end', padding: 20, backgroundColor: 'rgba(4,35,24,0.58)', gap: 10 },
  homeCarouselTitle: { fontSize: 27, lineHeight: 33, fontWeight: '900', color: C.white },
  homeCarouselText: { fontSize: 13, lineHeight: 20, color: '#E4F4E9' },
  carouselDots: { flexDirection: 'row', gap: 7, marginTop: 5 },
  carouselDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.55)' },
  carouselDotActive: { width: 22, backgroundColor: C.lime },
  weatherCard: { backgroundColor: C.white, borderRadius: 20, padding: 16, gap: 10, ...shadow },
  weatherHead: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  weatherIcon: { width: 43, height: 43, borderRadius: 14, backgroundColor: '#FFF4E4', alignItems: 'center', justifyContent: 'center' },
  weatherTitle: { color: C.ink, fontSize: 14, fontWeight: '900' },
  weatherSub: { color: C.greenDark, fontSize: 12, fontWeight: '800', marginTop: 3 },
  weatherHint: { color: C.muted, fontSize: 11, lineHeight: 17 },
  weatherActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  weatherRefresh: { width: 42, height: 42, borderRadius: 13, backgroundColor: C.greenSoft, alignItems: 'center', justifyContent: 'center' },
  supermanHero: { backgroundColor: C.greenDark, borderRadius: 18, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 11 },
  supermanAvatar: { width: 46, height: 46, borderRadius: 16, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
  supermanTitle: { color: C.white, fontWeight: '900', fontSize: 15, letterSpacing: 1 },
  supermanSub: { color: '#D4E9DD', fontSize: 11, marginTop: 3 },
  onlineDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: C.lime },
  chatBubble: { maxWidth: '88%', borderRadius: 17, padding: 13 },
  chatBot: { backgroundColor: C.white, borderWidth: 1, borderColor: C.line, alignSelf: 'flex-start' },
  chatUser: { backgroundColor: C.green, alignSelf: 'flex-end' },
  chatText: { color: C.ink, fontSize: 13, lineHeight: 19 },
  chatQuickRow: { flexDirection: 'row', gap: 6, paddingVertical: 8 },
  chatQuick: { flex: 1, backgroundColor: C.greenSoft, borderRadius: 10, padding: 8 },
  chatQuickText: { color: C.greenDark, fontSize: 10, fontWeight: '800', textAlign: 'center' },
  chatInputRow: { flexDirection: 'row', gap: 9, paddingTop: 8 },
  chatInput: { flex: 1, minHeight: 46, maxHeight: 90, borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, paddingHorizontal: 13, paddingVertical: 10, color: C.ink },
  chatSend: { width: 47, height: 47, borderRadius: 15, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
  hero: { padding: 20, borderRadius: 25, backgroundColor: C.greenDark, gap: 12, overflow: 'hidden' },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  heroMark: { width: 48, height: 48, borderRadius: 17, backgroundColor: C.lime, alignItems: 'center', justifyContent: 'center' },
  eyebrow: { fontSize: 10, fontWeight: '900', letterSpacing: 1.5, color: '#C7E8A1' },
  heroGreeting: { fontSize: 24, lineHeight: 30, fontWeight: '900', color: C.white, letterSpacing: -0.6 },
  heroSub: { fontSize: 13, lineHeight: 20, color: '#D4E9DD' },
  heroActions: { gap: 9, marginTop: 7 },
  heroAction: { backgroundColor: C.green, padding: 13, borderRadius: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  heroActionText: { color: C.white, fontSize: 13, fontWeight: '800' },
  heroActionAlt: { backgroundColor: C.lime, padding: 13, borderRadius: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  heroActionAltText: { color: C.greenDark, fontSize: 13, fontWeight: '800' },
  statsRow: { flexDirection: 'row', gap: 9 },
  statCard: { flex: 1, backgroundColor: C.white, borderRadius: 16, padding: 13, ...shadow },
  statValue: { fontSize: 23, fontWeight: '900', color: C.greenDark },
  statLabel: { fontSize: 10, color: C.muted, fontWeight: '700', marginTop: 3 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 },
  sectionTitle: { fontSize: 16, fontWeight: '900', color: C.ink, letterSpacing: -0.3 },
  sectionAction: { fontSize: 12, fontWeight: '800', color: C.green },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickCard: { width: '48%', backgroundColor: C.white, padding: 13, borderRadius: 17, ...shadow },
  quickIcon: { width: 35, height: 35, borderRadius: 12, backgroundColor: C.greenSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 9 },
  quickTitle: { fontSize: 13, fontWeight: '900', color: C.ink },
  quickSub: { fontSize: 10, color: C.muted, marginTop: 3, lineHeight: 15 },
  reportCard: { backgroundColor: C.white, borderRadius: 18, padding: 14, ...shadow },
  reportTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  reportIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: '#FFF2E5', alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 13, color: C.ink, fontWeight: '800', lineHeight: 19 },
  cardSub: { fontSize: 11, color: C.muted, lineHeight: 17, marginTop: 3 },
  statusPill: { backgroundColor: '#EDF4EF', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 20 },
  statusText: { color: C.greenDark, fontSize: 9, fontWeight: '900' },
  reportFooter: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 10, marginTop: 12, flexDirection: 'row', justifyContent: 'space-between' },
  dateText: { fontSize: 10, color: C.muted },
  reportType: { fontSize: 9, color: C.green, fontWeight: '900', letterSpacing: 0.8 },
  empty: { backgroundColor: C.white, padding: 25, borderRadius: 18, alignItems: 'center', gap: 7 },
  emptyTitle: { fontSize: 14, color: C.ink, fontWeight: '800' },
  emptyText: { fontSize: 11, lineHeight: 17, color: C.muted, textAlign: 'center' },
  button: { minHeight: 48, paddingHorizontal: 16, borderRadius: 14, backgroundColor: C.green, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  buttonSecondary: { backgroundColor: C.greenSoft, borderWidth: 1, borderColor: '#D5EBDD' },
  buttonText: { fontSize: 13, fontWeight: '900', color: C.white },
  pageTitle: { fontSize: 25, fontWeight: '900', color: C.ink, letterSpacing: -0.7 },
  pageSub: { fontSize: 12, lineHeight: 19, color: C.muted, marginTop: -8 },
  segment: { flexDirection: 'row', backgroundColor: '#E8EFEA', borderRadius: 14, padding: 4 },
  segmentItem: { flex: 1, paddingVertical: 11, borderRadius: 11, alignItems: 'center' },
  segmentActive: { backgroundColor: C.white, ...shadow },
  segmentText: { fontSize: 12, color: C.muted, fontWeight: '800' },
  segmentTextActive: { color: C.greenDark },
  fieldWrap: { gap: 7 },
  fieldLabel: { fontSize: 11, color: C.ink, fontWeight: '900' },
  input: { backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderRadius: 13, minHeight: 48, paddingHorizontal: 14, fontSize: 13, color: C.ink },
  textArea: { minHeight: 115, paddingTop: 13 },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  categoryChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, paddingVertical: 9, borderRadius: 22, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  categoryChipActive: { backgroundColor: C.green, borderColor: C.green },
  categoryText: { fontSize: 10, color: C.ink, fontWeight: '800' },
  attachRow: { flexDirection: 'row', gap: 8 },
  attachButton: { flex: 1, minHeight: 48, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: C.greenSoft, borderRadius: 13 },
  attachText: { color: C.greenDark, fontWeight: '800', fontSize: 10 },
  fileInfo: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: C.white, padding: 10, borderRadius: 10 },
  fileName: { flex: 1, fontSize: 11, color: C.ink },
  gpsInfo: { color: C.green, fontSize: 10, fontWeight: '700' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 5 },
  checkText: { fontSize: 11, color: C.ink },
  privacyNote: { color: C.muted, fontSize: 10, lineHeight: 16, textAlign: 'center', paddingHorizontal: 12 },
  pendingBox: { backgroundColor: '#FFF8ED', borderColor: '#F2DFC2', borderWidth: 1, padding: 13, borderRadius: 15, gap: 7 },
  pendingTitle: { color: '#9A5A13', fontSize: 13, fontWeight: '900' },
  pendingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 7, borderTopWidth: 1, borderTopColor: '#F1E3CF' },
  pendingText: { fontSize: 11, color: C.ink, flex: 1 },
  vertHero: { backgroundColor: '#236B4B', padding: 20, borderRadius: 23, gap: 10 },
  vertTitle: { color: C.white, fontSize: 23, fontWeight: '900' },
  vertSub: { color: '#E1F2E7', fontSize: 12, lineHeight: 19 },
  campaignCard: { backgroundColor: C.white, borderRadius: 17, padding: 15, gap: 5, ...shadow },
  campaignTag: { fontSize: 9, fontWeight: '900', color: C.green, letterSpacing: 1 },
  profileCard: { backgroundColor: C.white, padding: 22, borderRadius: 20, alignItems: 'center', gap: 7, ...shadow },
  avatar: { width: 65, height: 65, borderRadius: 22, backgroundColor: C.greenSoft, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: C.green, fontSize: 27, fontWeight: '900' },
  profileName: { color: C.ink, fontSize: 18, fontWeight: '900' },
  profileDivider: { height: 1, width: '100%', backgroundColor: C.line, marginVertical: 7 },
  roleTag: { color: C.green, backgroundColor: C.greenSoft, paddingHorizontal: 13, paddingVertical: 6, borderRadius: 20, fontSize: 10, fontWeight: '900' },
  adminActionRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  adminAction: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 7, paddingHorizontal: 10, borderRadius: 10, backgroundColor: C.greenSoft },
  adminActionText: { color: C.greenDark, fontSize: 11, fontWeight: '800' },
  settingsCard: { backgroundColor: C.white, borderRadius: 18, paddingHorizontal: 15, ...shadow },
  settingsTitle: { color: C.ink, fontSize: 14, fontWeight: '900', paddingVertical: 14 },
  settingsRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderTopWidth: 1, borderTopColor: C.line },
  settingsText: { flex: 1, color: C.ink, fontSize: 12, fontWeight: '700' },
  version: { color: C.muted, textAlign: 'center', fontSize: 10, marginTop: 8 },
  authContent: { padding: 24, flexGrow: 1, justifyContent: 'center', gap: 13 },
  authLogo: { width: 65, height: 65, backgroundColor: C.green, borderRadius: 22, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  authTitle: { textAlign: 'center', color: C.ink, fontSize: 24, fontWeight: '900' },
  authSub: { textAlign: 'center', color: C.muted, fontSize: 12, lineHeight: 19, marginBottom: 8 },
  authCard: { backgroundColor: C.white, borderRadius: 22, padding: 18, gap: 15, ...shadow },
  authLink: { alignItems: 'center', padding: 10 },
  authFoot: { color: C.muted, fontSize: 12 },
  stepCard: { backgroundColor: C.white, borderRadius: 17, padding: 16, gap: 5, ...shadow },
  stepNumber: { color: C.green, fontSize: 12, fontWeight: '900' },
  notificationCard: { backgroundColor: C.white, borderRadius: 16, padding: 14, flexDirection: 'row', gap: 11, ...shadow },
  notificationDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: C.green, marginTop: 5 },
  errorBanner: { backgroundColor: '#FCE9E9', padding: 10, marginHorizontal: 16, borderRadius: 10 },
  errorText: { color: C.red, fontSize: 11, fontWeight: '700' },
  topBarTitle: { fontSize: 16, color: C.ink, fontWeight: '900' },
  tabBar: { flexDirection: 'row', backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8, paddingBottom: Platform.OS === 'ios' ? 3 : 7 },
  tabItem: { flex: 1, alignItems: 'center', gap: 3, position: 'relative', paddingVertical: 3 },
  tabLabel: { fontSize: 9, color: '#8A9991', fontWeight: '700' },
  tabLabelActive: { color: C.green, fontWeight: '900' },
  tabIndicator: { position: 'absolute', top: -8, height: 3, width: 24, borderRadius: 3, backgroundColor: C.green }
});

export default function App() {
  return <SafeAreaProvider><AppContent /></SafeAreaProvider>;
}
