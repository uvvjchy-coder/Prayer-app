import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { Coordinates, CalculationMethod, PrayerTimes } from 'adhan';

// Show the alert even when the app is open
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const PRAYERS = [
  ['fajr', 'Fajr'],
  ['dhuhr', 'Dhuhr'],
  ['asr', 'Asr'],
  ['maghrib', 'Maghrib'],
  ['isha', 'Isha'],
];

// Change the method here if your local mosque uses a different one
const timesFor = (coords, date) =>
  new PrayerTimes(coords, date, CalculationMethod.MuslimWorldLeague());

async function scheduleAlerts(coords) {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('prayers', {
      name: 'Prayer times',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
    });
  }
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== 'granted') return 'Turn on notifications to get alerts.';

  await Notifications.cancelAllScheduledNotificationsAsync();

  // Schedule the next 7 days
  for (let day = 0; day < 7; day++) {
    const date = new Date();
    date.setDate(date.getDate() + day);
    const times = timesFor(coords, date);

    for (const [key, name] of PRAYERS) {
      if (times[key] <= new Date()) continue;
      await Notifications.scheduleNotificationAsync({
        content: { title: name, body: `It is time for ${name}.`, sound: 'default' },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: times[key],
          channelId: 'prayers',
        },
      });
    }
  }
  return 'Alerts set for 7 days. Open the app weekly to renew them.';
}

export default function App() {
  const [times, setTimes] = useState(null);
  const [message, setMessage] = useState('Finding your location...');

  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          setMessage('Allow location access, then reopen the app.');
          return;
        }
        const { coords } = await Location.getCurrentPositionAsync({});
        const place = new Coordinates(coords.latitude, coords.longitude);
        setTimes(timesFor(place, new Date()));
        setMessage(await scheduleAlerts(place));
      } catch (e) {
        setMessage('Something went wrong: ' + e.message);
      }
    })();
  }, []);

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Prayer times</Text>
      {times &&
        PRAYERS.map(([key, name]) => (
          <View key={key} style={styles.row}>
            <Text style={styles.text}>{name}</Text>
            <Text style={styles.text}>
              {times[key].toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </Text>
          </View>
        ))}
      <Text style={styles.note}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', padding: 28, backgroundColor: '#10243e' },
  title: { fontSize: 32, color: '#f2c96d', marginBottom: 24 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderColor: '#2b4364',
  },
  text: { fontSize: 22, color: '#ffffff' },
  note: { marginTop: 24, color: '#b7c6dc' },
});
