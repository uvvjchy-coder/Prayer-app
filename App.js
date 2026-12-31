import { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, ImageBackground, StyleSheet, Platform, StatusBar } from 'react-native';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Coordinates, CalculationMethod, PrayerTimes } from 'adhan';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

const PRAYERS = [['fajr', 'Fajr'], ['dhuhr', 'Dhuhr'], ['asr', 'Asr'], ['maghrib', 'Maghrib'], ['isha', 'Isha']];
const CITIES = [
  { name: 'Erbil', latitude: 36.191, longitude: 44.009 },
  { name: 'Slemani', latitude: 35.561, longitude: 45.43 },
  { name: 'Kirkuk', latitude: 35.468, longitude: 44.392 },
  { name: 'Duhok', latitude: 36.867, longitude: 42.988 },
  { name: 'Halabja', latitude: 35.178, longitude: 45.986 },
];

const timesFor = (p, date) =>
  new PrayerTimes(new Coordinates(p.latitude, p.longitude), date, CalculationMethod.MuslimWorldLeague());

async function setAlarms(place, on) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!on) return 'Alarm is off.';
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('prayers', {
      name: 'Prayer times', importance: Notifications.AndroidImportance.HIGH, sound: 'default',
    });
  }
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== 'granted') return 'Allow notifications in your phone settings.';
  for (let day = 0; day < 7; day++) {
    const date = new Date();
    date.setDate(date.getDate() + day);
    const times = timesFor(place, date);
    for (const [key, name] of PRAYERS) {
      if (times[key] <= new Date()) continue;
      await Notifications.scheduleNotificationAsync({
        content: { title: name, body: `It is time for ${name} in ${place.name}.`, sound: 'default' },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: times[key], channelId: 'prayers' },
      });
    }
  }
  return 'Alarm is on for 7 days. Open the app weekly to renew it.';
}

function Button({ label, onPress }) {
  return (
    <Pressable style={s.button} onPress={onPress}>
      <Text style={s.buttonText}>{label}</Text>
    </Pressable>
  );
}

function Prayers() {
  const [place, setPlace] = useState(null);
  const [alarm, setAlarm] = useState(false);
  const [city, setCity] = useState('');
  const [message, setMessage] = useState('Tap your city to start.');

  const apply = async (p, on) => {
    setPlace(p);
    setAlarm(on);
    try {
      await AsyncStorage.setItem('settings', JSON.stringify({ place: p, alarm: on }));
      if (p) setMessage(await setAlarms(p, on));
    } catch (e) {
      setMessage('Something went wrong: ' + e.message);
    }
  };

  useEffect(() => {
    AsyncStorage.getItem('settings').then((v) => {
      if (!v) return;
      const saved = JSON.parse(v);
      if (saved.place) apply(saved.place, saved.alarm);
    });
  }, []);

  const find = async (useGps) => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return setMessage('Allow location so the app can find places.');
      setMessage('Searching...');
      if (useGps) {
        const { coords } = await Location.getCurrentPositionAsync({});
        return apply({ name: 'My location', latitude: coords.latitude, longitude: coords.longitude }, alarm);
      }
      const [found] = await Location.geocodeAsync(city.trim());
      if (!found) return setMessage('City not found. Try adding the country.');
      apply({ name: city.trim(), latitude: found.latitude, longitude: found.longitude }, alarm);
    } catch (e) {
      setMessage('Could not find it: ' + e.message);
    }
  };

  const times = place && timesFor(place, new Date());

  return (
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      <Text style={s.title}>sarasn</Text>
      <Text style={s.note}>{place ? place.name : 'No city chosen'}</Text>
      <View style={[s.line, s.wrap]}>
        {CITIES.map((c) => <Button key={c.name} label={c.name} onPress={() => apply(c, alarm)} />)}
      </View>
      <TextInput style={s.input} value={city} onChangeText={setCity} placeholder="Other city, country" placeholderTextColor="#aab" />
      <View style={s.line}>
        <Button label="Change city" onPress={() => city.trim() && find(false)} />
        <Button label="Use my location" onPress={() => find(true)} />
      </View>
      {times && (
        <View style={s.card}>
          {PRAYERS.map(([key, name]) => (
            <View key={key} style={s.row}>
              <Text style={s.text}>{name}</Text>
              <Text style={s.text}>{times[key].toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
            </View>
          ))}
        </View>
      )}
      <View style={s.line}>
        <Button label={alarm ? 'Turn alarm OFF' : 'Turn alarm ON'} onPress={() => (place ? apply(place, !alarm) : setMessage('Choose a city first.'))} />
      </View>
      <Text style={s.note}>{message}</Text>
    </ScrollView>
  );
}

function Quran() {
  const [page, setPage] = useState(null);
  const [ayahs, setAyahs] = useState([]);
  const [status, setStatus] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    AsyncStorage.getItem('page').then((v) => setPage(Number(v) || 1));
  }, []);

  useEffect(() => {
    if (!page) return;
    let current = true;
    setAyahs([]);
    setStatus('Loading...');
    AsyncStorage.setItem('page', String(page));
    (async () => {
      try {
        let saved = await AsyncStorage.getItem('quran' + page);
        if (!saved) {
          const res = await fetch(`https://api.alquran.cloud/v1/page/${page}/quran-uthmani`);
          if (!res.ok) throw new Error();
          saved = JSON.stringify((await res.json()).data.ayahs);
          await AsyncStorage.setItem('quran' + page, saved);
        }
        if (current) {
          setAyahs(JSON.parse(saved));
          setStatus('');
        }
      } catch {
        if (current) setStatus('Could not load. Check your internet and tap Try again.');
      }
    })();
    return () => { current = false; };
  }, [page, retry]);

  if (!page) return null;
  const go = (n) => setPage(Math.min(604, Math.max(1, n)));

  return (
    <View style={s.flex}>
      <ScrollView key={page} contentContainerStyle={s.page}>
        <View style={s.card}>
          {!!status && <Text style={s.note}>{status}</Text>}
          {!!status && status !== 'Loading...' && <View style={s.line}><Button label="Try again" onPress={() => setRetry(retry + 1)} /></View>}
          <Text style={s.arabic}>{ayahs.map((a) => `${a.text} ﴿${a.numberInSurah}﴾ `).join('')}</Text>
        </View>
      </ScrollView>
      <View style={s.line}>
        <Button label="Previous" onPress={() => go(page - 1)} />
        <Text style={s.text}>{page} / 604</Text>
        <Button label="Next" onPress={() => go(page + 1)} />
      </View>
    </View>
  );
}

export default function App() {
  const [tab, setTab] = useState('prayers');
  return (
    <ImageBackground source={require('./background.png')} style={s.flex} resizeMode="cover">
      <StatusBar barStyle="light-content" />
      <View style={s.safe}>
        <View style={s.flex}>{tab === 'prayers' ? <Prayers /> : <Quran />}</View>
        <View style={s.line}>
          <Button label="Prayer times" onPress={() => setTab('prayers')} />
          <Button label="Quran" onPress={() => setTab('quran')} />
        </View>
      </View>
    </ImageBackground>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, paddingTop: 44, paddingBottom: 48 },
  page: { padding: 20 },
  title: { fontSize: 34, color: '#f2c96d', textAlign: 'center' },
  note: { color: '#e3e8f0', textAlign: 'center', marginVertical: 8 },
  input: { backgroundColor: '#0b1830dd', color: '#fff', borderRadius: 10, padding: 12 },
  line: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 12, marginVertical: 8 },
  wrap: { flexWrap: 'wrap' },
  button: { backgroundColor: '#f2c96d', borderRadius: 10, paddingVertical: 11, paddingHorizontal: 16 },
  buttonText: { color: '#10243e', fontWeight: 'bold' },
  card: { backgroundColor: '#0b1830dd', borderRadius: 14, padding: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10 },
  text: { fontSize: 20, color: '#fff' },
  arabic: { fontSize: 25, lineHeight: 52, color: '#fff', textAlign: 'center', writingDirection: 'rtl' },
});
