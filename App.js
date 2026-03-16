
import React, { useEffect, useState, useRef } from 'react';
import {
  View, Text, TouchableOpacity, Image,
  ScrollView, StyleSheet, Platform, TextInput, Alert, LogBox, Share
} from 'react-native';

// Firebase Setup
import { initializeApp, getApps, getApp } from "firebase/app";
import {
  initializeAuth, getReactNativePersistence, getAuth,
  browserLocalPersistence, signInAnonymously
} from 'firebase/auth';
import ReactNativeAsyncStorage from '@react-native-async-storage/async-storage';

LogBox.ignoreLogs(['[object Object]', 'postMessage', 'Setting a timer']);

const firebaseConfig = {
  apiKey: "AIzaSyBVw51yYb2IiQluuohzDvp6KC_x_1cZqN8",
  authDomain: "cruze-widraw.firebaseapp.com",
  databaseURL: "https://cruze-widraw-default-rtdb.firebaseio.com",
  projectId: "cruze-widraw",
  storageBucket: "cruze-widraw.firebasestorage.app",
  messagingSenderId: "1067301394104",
  appId: "1:1067301394104:web:539ab6dc570a809416064d"
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
const DB_URL = firebaseConfig.databaseURL;
let auth;
try {
  auth = initializeAuth(app, {
    persistence: Platform.OS === 'web' ? browserLocalPersistence : getReactNativePersistence(ReactNativeAsyncStorage),
  });
} catch (e) { auth = getAuth(app); }

const showAlert = (title, message) => {
  if (Platform.OS === 'web') window.alert(`${title}: ${message}`);
  else Alert.alert(title, message);
};

// --- CONFIGURATION ---
const LONG_VIDEO_ID = "jfKfPfyJRdk"; 
const FOUR_HOURS_MS = 14400000; 
const POINT_VALUE = 0.001; // 1,000 pts = 1 GH₵
const MIN_POINTS_WITHDRAW = 50000; // 50 GH₵

export default function App() {
  const [activeTab, setActiveTab] = useState('home');
  const [userId, setUserId] = useState(null);
  const [points, setPoints] = useState(0);
  const [videos, setVideos] = useState([]);
  const [searchQuery, setSearchQuery] = useState('ghana music');
  const [selectedVideo, setSelectedVideo] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [secondsWatched, setSecondsWatched] = useState(0);
  const [isAdBlocker, setIsAdBlocker] = useState(false);

  // --- STATS ---
  const [dailyWatchCount, setDailyWatchCount] = useState(0); 
  const [longVideoProgress, setLongVideoProgress] = useState(0);
  const [lastHourlyClaim, setLastHourlyClaim] = useState(0);
  const [hourlyTimer, setHourlyTimer] = useState("");
  const [longWatchCount, setLongWatchCount] = useState(0); 
  const [referredBy, setReferredBy] = useState(null);
  const [referralBonusPaid, setReferralBonusPaid] = useState(false);

  // --- WITHDRAW INPUTS ---
  const [wdName, setWdName] = useState("");
  const [wdNumber, setWdNumber] = useState("");
  const [wdAmount, setWdAmount] = useState("");

  const webPlayerRef = useRef(null);

  useEffect(() => {
    const init = async () => {
      let refBy = null;
      if (Platform.OS === 'web') {
        const ytTag = document.createElement('script');
        ytTag.src = "https://www.youtube.com/iframe_api";
        document.body.appendChild(ytTag);
        
        const adScript = document.createElement('script');
        adScript.src = "https://js.onclckmn.com/static/onclicka.js";
        adScript.setAttribute('data-admpid', '372695');
        adScript.id = "ad-check";
        adScript.async = true;
        document.body.appendChild(adScript);

        setTimeout(() => {
            const adTag = document.getElementById('ad-check');
            if (!adTag || window.onclicka === undefined) setIsAdBlocker(true);
        }, 6000);

        refBy = new URLSearchParams(window.location.search).get('ref');
      }

      try {
        const userCred = await signInAnonymously(auth);
        const uid = userCred.user.uid;
        setUserId(uid);

        const res = await fetch(`${DB_URL}/users/${uid}.json`);
        const data = await res.json();
        const today = new Date().toDateString();

        if (data) {
          const isNewDay = data.lastResetDate !== today;
          setPoints(data.points || 0);
          setDailyWatchCount(isNewDay ? 0 : (data.dailyWatchCount || 0));
          setLastHourlyClaim(data.lastHourlyClaim || 0);
          setLongVideoProgress(data.longVideoProgress || 0);
          setLongWatchCount(data.longWatchCount || 0);
          setReferredBy(data.referredBy || null);
          setReferralBonusPaid(data.referralBonusPaid || false);

          if (isNewDay) {
            await fetch(`${DB_URL}/users/${uid}.json`, { 
                method: 'PATCH', body: JSON.stringify({ dailyWatchCount: 0, lastResetDate: today }) 
            });
          }
        } else {
          await fetch(`${DB_URL}/users/${uid}.json`, { 
            method: 'PUT', body: JSON.stringify({ points: 20, dailyWatchCount: 0, lastResetDate: today, longWatchCount: 0, referredBy: refBy }) 
          });
          setPoints(20); setReferredBy(refBy);
        }
        fetchVideos(searchQuery);
      } catch (e) { console.log(e); }
    };
    init();
  }, []);

  useEffect(() => {
    let itv = null;
    if (playing && activeTab === 'home') {
      itv = setInterval(() => {
        setSecondsWatched(s => s + 1);
        if (selectedVideo === LONG_VIDEO_ID) setLongVideoProgress(p => p + 1);
      }, 1000);
    } else clearInterval(itv);
    return () => clearInterval(itv);
  }, [playing, activeTab, selectedVideo]);

  useEffect(() => {
    const itv = setInterval(() => {
      const diff = Date.now() - lastHourlyClaim;
      if (diff < FOUR_HOURS_MS) {
        const rem = FOUR_HOURS_MS - diff;
        const h = Math.floor(rem / 3600000);
        const m = Math.floor((rem % 3600000) / 60000);
        const s = Math.floor((rem % 60000) / 1000);
        setHourlyTimer(`${h}h ${m}m ${s}s`);
      } else setHourlyTimer("READY");
    }, 1000);
    return () => clearInterval(itv);
  }, [lastHourlyClaim]);

  useEffect(() => {
    if (Platform.OS === 'web' && selectedVideo && activeTab === 'home') {
      const setup = () => {
        if (webPlayerRef.current?.destroy) webPlayerRef.current.destroy();
        webPlayerRef.current = new window.YT.Player('web-v', {
          videoId: selectedVideo,
          events: { 'onStateChange': (e) => setPlaying(e.data === 1) }
        });
      };
      if (window.YT?.Player) setup();
      else window.onYouTubeIframeAPIReady = setup;
    }
  }, [selectedVideo, activeTab]);

  const handleClaim = async () => {
    if (isAdBlocker) return showAlert("AdBlocker", "Turn off AdBlock to claim points.");
    if (dailyWatchCount >= 10) return showAlert("Limit", "Daily limit of 10 videos reached.");
    
    const earned = Math.floor(secondsWatched / 10);
    if (earned < 1) return showAlert("Wait", "Watch at least 10 seconds.");
    
    let newLWC = longWatchCount;
    if (secondsWatched >= 50) newLWC += 1;

    try {
      const nt = points + earned;
      const newDaily = dailyWatchCount + 1;
      await fetch(`${DB_URL}/users/${userId}.json`, { 
        method: 'PATCH', body: JSON.stringify({ points: nt, dailyWatchCount: newDaily, longWatchCount: newLWC, longVideoProgress }) 
      });
      setPoints(nt); setDailyWatchCount(newDaily); setLongWatchCount(newLWC);

      if (newLWC === 5 && referredBy && !referralBonusPaid) {
        const rRes = await fetch(`${DB_URL}/users/${referredBy}.json`);
        const rData = await rRes.json();
        if (rData) {
          await fetch(`${DB_URL}/users/${referredBy}.json`, { method: 'PATCH', body: JSON.stringify({ points: (rData.points || 0) + 50 }) });
          await fetch(`${DB_URL}/users/${userId}.json`, { method: 'PATCH', body: JSON.stringify({ referralBonusPaid: true }) });
          setReferralBonusPaid(true);
        }
      }
      setSecondsWatched(0); setPlaying(false);
      showAlert("Success", `+${earned} Pts!`);
    } catch (e) {}
  };

  const handleWithdraw = () => {
    const amount = parseInt(wdAmount);
    if (!wdName || !wdNumber || !amount) return showAlert("Error", "Please fill all fields.");
    if (amount > points) return showAlert("Error", "Insufficient points.");
    if (amount < MIN_POINTS_WITHDRAW) return showAlert("Error", "Minimum is 50,000 Points (GH₵ 50)");

    showAlert("Request Sent", `GH₵ ${(amount * POINT_VALUE).toFixed(2)} will be sent to ${wdName} (${wdNumber}) within 24 hours.`);
    setWdAmount("");
  };

  const fetchVideos = async (q) => {
    try {
      const res = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&q=${encodeURIComponent(q)}&type=video&maxResults=10&key=AIzaSyAD3c_rWH5Ar20wPXgwWo2-l6cB2jmjojo`);
      const data = await res.json();
      if (data.items) { setVideos(data.items); setSelectedVideo(data.items[0].id.videoId); }
    } catch (e) {}
  };

  return (
    <View style={styles.container}>
      {activeTab === 'home' && (
        <ScrollView style={styles.content}>
          <View style={styles.searchBar}><TextInput style={styles.searchInput} placeholder="Search CediStream..." placeholderTextColor="#666" value={searchQuery} onChangeText={setSearchQuery} onSubmitEditing={() => fetchVideos(searchQuery)} /></View>
          <div id="web-v" style={{ width: '100%', height: '230px', backgroundColor: '#000' }}></div>
          <View style={styles.timerRow}>
            <View><Text style={styles.whiteB}>⏱ {secondsWatched}s</Text><Text style={styles.grayS}>{Math.floor(secondsWatched/10)} Pts</Text></View>
            <TouchableOpacity style={styles.redBtnSmall} onPress={handleClaim}><Text style={styles.whiteB}>CLAIM</Text></TouchableOpacity>
          </View>
          <View style={styles.limitBar}><Text style={styles.grayS}>Today's Progress: {dailyWatchCount} / 10 Videos</Text></View>
          {videos.map(v => (
            <TouchableOpacity key={v.id.videoId} style={styles.vCard} onPress={() => {setPlaying(false); setSecondsWatched(0); setSelectedVideo(v.id.videoId);}}>
              <Image source={{uri: v.snippet.thumbnails.medium.url}} style={styles.vThumb} />
              <View style={{flex:1}}><Text style={styles.vTitle} numberOfLines={2}>{v.snippet.title}</Text><Text style={styles.grayS}>{v.snippet.channelTitle}</Text></View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {activeTab === 'tasks' && (
        <ScrollView style={styles.content}>
          <Text style={styles.pageTitle}>CediStream Tasks</Text>
          <View style={styles.taskCard}>
            <Text style={styles.whiteB}>🕒 4-Hour Bonus (25 pts)</Text>
            <TouchableOpacity style={[styles.taskBtn, hourlyTimer !== "READY" && {backgroundColor:'#333'}]} onPress={async () => {
                if(hourlyTimer !== "READY") return;
                const now = Date.now();
                await fetch(`${DB_URL}/users/${userId}.json`, { method: 'PATCH', body: JSON.stringify({ points: points+25, lastHourlyClaim: now }) });
                setPoints(points+25); setLastHourlyClaim(now); showAlert("Done", "+25 Pts!");
            }}><Text style={styles.whiteB}>{hourlyTimer}</Text></TouchableOpacity>
          </View>
          <View style={styles.taskCard}>
             <Text style={styles.whiteB}>Task: Deep Diver (1hr Featured)</Text>
             <Text style={styles.grayS}>Status: {Math.floor(longVideoProgress / 60)} / 60 mins</Text>
             <TouchableOpacity style={styles.taskBtn} onPress={() => {setSelectedVideo(LONG_VIDEO_ID); setActiveTab('home');}}><Text style={styles.whiteB}>WATCH FEATURED</Text></TouchableOpacity>
          </View>
          <View style={styles.taskCard}>
            <Text style={styles.whiteB}>🤝 Refer Friend (50 pts)</Text>
            <TouchableOpacity style={styles.taskBtn} onPress={() => { Share.share({ message: `Start earning: ${window.location.origin}?ref=${userId}` }); }}><Text style={styles.whiteB}>INVITE</Text></TouchableOpacity>
          </View>
        </ScrollView>
      )}

      {activeTab === 'withdraw' && (
        <ScrollView style={styles.content}>
           <Text style={styles.pageTitle}>MY WALLET</Text>
           <View style={{alignItems:'center', margin:20}}>
              <Text style={styles.balanceText}>{points} Pts</Text>
              <Text style={styles.cediValue}>Value: GH₵ {(points * POINT_VALUE).toFixed(2)}</Text>
           </View>
           
           <TextInput placeholder="Mobile Money Full Name" placeholderTextColor="#555" style={styles.input} value={wdName} onChangeText={setWdName} />
           <TextInput placeholder="Mobile Money Number" placeholderTextColor="#555" style={styles.input} keyboardType="numeric" value={wdNumber} onChangeText={setWdNumber} />
           <TextInput placeholder="Points to Withdraw" placeholderTextColor="#555" style={styles.input} keyboardType="numeric" value={wdAmount} onChangeText={setWdAmount} />
           
           <View style={{paddingHorizontal:25, marginTop:10}}>
              <Text style={{color:'#FF0000', fontSize:12}}>* Minimum Withdrawal: 50,000 Pts (GH₵ 50)</Text>
              <Text style={{color:'#00FF00', fontSize:12}}>* Withdrawal Value: GH₵ {(parseInt(wdAmount || 0) * POINT_VALUE).toFixed(2)}</Text>
           </View>

           <TouchableOpacity style={styles.redBtnLarge} onPress={handleWithdraw}><Text style={styles.whiteB}>SUBMIT PAYOUT</Text></TouchableOpacity>
        </ScrollView>
      )}

      <View style={styles.navbar}>
        {['home', 'tasks', 'withdraw'].map(t => (
          <TouchableOpacity key={t} onPress={() => {setPlaying(false); setActiveTab(t);}} style={styles.navItem}>
             <Text style={[styles.navText, activeTab === t && {color:'#FF0000'}]}>{t.toUpperCase()}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0F0F0F' },
  content: { flex: 1, marginBottom: 70 },
  searchBar: { padding: 10 },
  searchInput: { backgroundColor: '#222', color: 'white', borderRadius: 20, paddingHorizontal: 15, height: 40 },
  timerRow: { flexDirection: 'row', padding: 15, justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderColor: '#222' },
  limitBar: { padding: 8, backgroundColor: '#111', alignItems: 'center' },
  whiteB: { color: 'white', fontWeight: 'bold' },
  grayS: { color: '#888', fontSize: 12 },
  redBtnSmall: { backgroundColor: '#FF0000', padding: 10, borderRadius: 5 },
  vCard: { flexDirection: 'row', paddingHorizontal: 15, marginVertical: 10 },
  vThumb: { width: 125, height: 75, borderRadius: 8, marginRight: 15 },
  vTitle: { color: 'white', fontSize: 14, fontWeight: 'bold' },
  pageTitle: { color: 'white', fontSize: 22, textAlign: 'center', marginTop: 40, fontWeight: 'bold' },
  taskCard: { backgroundColor: '#1A1A1A', margin: 15, padding: 20, borderRadius: 12 },
  taskBtn: { backgroundColor: '#FF0000', marginTop: 12, padding: 12, borderRadius: 8, alignItems: 'center' },
  balanceText: { color: '#00FF00', fontSize: 45, fontWeight: 'bold' },
  cediValue: { color: 'white', fontSize: 16 },
  input: { backgroundColor: '#1A1A1A', color: 'white', padding: 15, marginHorizontal: 20, marginVertical: 8, borderRadius: 10 },
  redBtnLarge: { backgroundColor: '#FF0000', margin: 20, padding: 15, borderRadius: 10, alignItems: 'center' },
  navbar: { flexDirection: 'row', height: 70, backgroundColor: '#0F0F0F', position: 'absolute', bottom: 0, width: '100%', justifyContent: 'space-around', alignItems: 'center', borderTopWidth: 1, borderColor: '#222' },
  navText: { color: '#888', fontSize: 10, fontWeight: 'bold' }
});
