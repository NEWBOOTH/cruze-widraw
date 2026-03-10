
import React, { useEffect, useState, useRef } from 'react';
import {
  View, Text, TouchableOpacity, Image,
  ScrollView, StyleSheet, Platform, TextInput, Alert, LogBox, Share
} from 'react-native';

// 1. Only import Mobile Player if not on web
let YoutubePlayer;
if (Platform.OS !== 'web') {
  YoutubePlayer = require('react-native-youtube-iframe').default;
}

import { initializeApp, getApps, getApp } from "firebase/app";
import {
  initializeAuth, getReactNativePersistence, getAuth,
  browserLocalPersistence, signInAnonymously
} from 'firebase/auth';
import ReactNativeAsyncStorage from '@react-native-async-storage/async-storage';

// Ignore specific console logs for a cleaner development experience
LogBox.ignoreLogs(['[object Object]', 'postMessage']);

// --- FIREBASE CONFIG ---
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
try { auth = getAuth(app); } catch (e) {
  auth = initializeAuth(app, {
    persistence: Platform.OS === 'web' ? browserLocalPersistence : getReactNativePersistence(ReactNativeAsyncStorage),
  });
}

const showAlert = (title, message) => {
  if (Platform.OS === 'web') window.alert(`${title}: ${message}`);
  else Alert.alert(title, message);
};

export default function App() {
  const [userId, setUserId] = useState(null);
  const [points, setPoints] = useState(0);
  const [videos, setVideos] = useState([]);
  const [selectedVideo, setSelectedVideo] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [secondsWatched, setSecondsWatched] = useState(0);
  const [screen, setScreen] = useState('watch');
  
  const playerRef = useRef(null); // Used for Web API

  // --- REFERRAL STATES ---
  const [referrerBonusGiven, setReferrerBonusGiven] = useState(false); // Track if referrer bonus was already given to avoid duplicates

  // --- 2. INITIALIZATION & AUTH ---
  useEffect(() => {
    const init = async () => {
      let referrerCodeFromUrl = null;
      // --- Get referrer code from URL if on web ---
      if (Platform.OS === 'web') {
        const urlParams = new URLSearchParams(window.location.search);
        referrerCodeFromUrl = urlParams.get('ref');
      }

      try {
        const userCred = await signInAnonymously(auth);
        const uid = userCred.user.uid;
        setUserId(uid);
        console.log("Logged in as:", uid);

        // Fetch user data using backticks
        const response = await fetch(`${DB_URL}/users/${uid}.json`);
        const userData = await response.json();

        if (userData === null) {
          // Genuinely a new user
          console.log("New user detected. Saving to DB...");
          const newUser = {
            points: 20, // Welcome bonus
            joinedAt: Date.now(),
            referredBy: null, // Will be set below if applicable
            referrerBonusGiven: false // Flag to prevent duplicate bonus
          };

          // --- Check if this new user was referred ---
          if (referrerCodeFromUrl && referrerCodeFromUrl !== uid) {
            newUser.referredBy = referrerCodeFromUrl;
            
            // --- Give bonus points to the referrer ---
            const referrerRef = `${DB_URL}/users/${referrerCodeFromUrl}.json`;
            const referrerResponse = await fetch(referrerRef);
            const referrerData = await referrerResponse.json();

            if (referrerData && referrerData.points !== undefined && !referrerData.referrerBonusGiven) {
              const newReferrerPoints = (referrerData.points || 0) + 50; // Referrer bonus
              await fetch(referrerRef, {
                method: 'PATCH',
                body: JSON.stringify({
                  points: newReferrerPoints,
                  referrerBonusGiven: true // Mark bonus as given
                })
              });
              console.log(`Gave ${referrerCodeFromUrl} 50 bonus points.`);
            }
          }

          await fetch(`${DB_URL}/users/${uid}.json`, {
            method: 'PUT',
            body: JSON.stringify(newUser)
          });
          setPoints(20);
        } else {
          // Existing user - load their points and referral status
          console.log("Welcome back! Points loaded:", userData.points);
          setPoints(userData.points || 0);
          setReferrerBonusGiven(userData.referrerBonusGiven || false); // Load this flag
        }
        fetchVideos();
      } catch (e) {
        console.log("Init Error:", e);
      }
    };
    init();
  }, []);

  // --- 3. WEB AUTO-PLAY DETECTION ---
  useEffect(() => {
    if (Platform.OS !== 'web' || !selectedVideo) return;

    if (!window.YT) {
      const tag = document.createElement('script');
      tag.src = "https://www.youtube.com/iframe_api";
      const firstScriptTag = document.getElementsByTagName('script')[0];
      firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);
    }

    const initPlayer = () => {
      if (playerRef.current && typeof playerRef.current.destroy === 'function') {
        playerRef.current.destroy();
      }
      
      playerRef.current = new window.YT.Player('web-player', {
        videoId: selectedVideo,
        events: {
          'onStateChange': (event) => {
            // 1 = Playing, 2 = Paused, 0 = Ended
            if (event.data === 1) setPlaying(true);
            else setPlaying(false);
          }
        }
      });
    };

    if (window.YT && window. YT.Player) {
      initPlayer();
    } else {
      window.onYouTubeIframeAPIReady = initPlayer;
    }
  }, [selectedVideo]);

  const fetchVideos = async () => {
    try {
      const res = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&q=ghana+news+today&type=video&maxResults=10&key=AIzaSyAD3c_rWH5Ar20wPXgwWo2-l6cB2jmjojo`);
      const data = await res.json();
      if (data.items) {
        setVideos(data.items);
        setSelectedVideo(data.items[0].id.videoId);
      }
    } catch (e) { console.log("API Error", e); }
  };

  useEffect(() => {
    let interval;
    if (playing) {
      interval = setInterval(() => setSecondsWatched(s => s + 1), 1000);
    } else {
      clearInterval(interval);
    }
    return () => clearInterval(interval);
  }, [playing]);

  const handleClaim = async () => {
    const earned = Math.floor(secondsWatched / 10);
    if (earned < 1) return showAlert("Wait", "Watch at least 10 seconds!");
    
    const newTotal = points + earned;
    try {
      const response = await fetch(`${DB_URL}/users/${userId}.json`, {
        method: 'PATCH',
        body: JSON.stringify({ points: newTotal })
      });
      if (response.ok) {
        setPoints(newTotal);
        setSecondsWatched(0);
        showAlert("Success", `Earned ${earned} points!`);
      }
    } catch (e) { console.log("Save Error", e); }
  };

  // --- REFERRAL LINK GENERATION ---
  const getReferralLink = () => {
    if (!userId) return "";
    const baseUrl = Platform.OS === 'web' ? window.location.origin : 'https://cruze-widraw.web.app'; // Fallback for mobile deploy
    return `${baseUrl}?ref=${userId}`;
  };

  const copyToClipboard = async () => {
    const link = getReferralLink();
    if (Platform.OS === 'web') {
      try {
        await navigator.clipboard.writeText(link);
        showAlert("Copied!", "Referral link copied to clipboard.");
      } catch (err) {
        console.error('Failed to copy!', err);
        showAlert("Copy Failed", "Could not copy link.");
      }
    } else {
      // For mobile, use the Share API
      try {
        await Share.share({
          message: `Check out this app! Use my referral link: ${link}`,
          url: link,
          title: 'Invite a Friend'
        });
      } catch (error) {
        console.error('Error sharing:', error.message);
      }
    }
  };

  // --- UI ---
  if (screen === 'withdraw') {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Withdraw</Text>
        <TextInput placeholder="Enter MoMo Number" style={styles.input} keyboardType="numeric" />
        <TouchableOpacity style={styles.btn} onPress={() => setScreen('watch')}>
          <Text style={styles.btnText}>Submit Request</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setScreen('watch')} style={{marginTop: 20}}><Text style={{color:'red', textAlign:'center'}}>Cancel</Text></TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.pointsText}>💰 {points} Pts</Text>
        <Text style={{color:'white'}}>Watching: {secondsWatched}s | Worth: {Math.floor(secondsWatched/10)} Pts</Text>
        <TouchableOpacity style={styles.claimBtn} onPress={handleClaim}>
          <Text style={styles.claimBtnText}>CLAIM POINTS</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setScreen('withdraw')} style={{marginTop: 10}}>
            <Text style={{color: 'white', textDecorationLine: 'underline'}}>Withdraw Cash</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.playerWrapper}>
        {Platform.OS === 'web' ? (
          <div id="web-player" style={{ width: '100%', height: '230px', backgroundColor: '#000' }}></div>
        ) : (
          selectedVideo && (
            <YoutubePlayer
              height={230}
              play={playing}
              videoId={selectedVideo}
              onChangeState={s => setPlaying(s === 'playing')}
            />
          )
        )}
      </View>

      {/* REFERRAL SECTION */}
      <View style={styles.referralSection}>
          <Text style={styles.referralTitle}>Invite Friends & Earn!</Text>
          <Text style={styles.referralSubtitle}>Give your friends 20pts when they join, and you get 50pts!</Text>
          <TouchableOpacity style={styles.shareButton} onPress={copyToClipboard}>
              <Text style={styles.shareButtonText}>Get Your Referral Link</Text>
          </TouchableOpacity>
      </View>

      <Text style={styles.listTitle}>More Videos:</Text>
      {videos.map(v => (
        <TouchableOpacity key={v.id.videoId} style={styles.card} onPress={() => {setSelectedVideo(v.id.videoId); setSecondsWatched(0); setPlaying(false);}}>
          <Image source={{uri: v.snippet.thumbnails.medium.url}} style={styles.thumb} />
          <View style={{flex:1}}><Text style={styles.vTitle}>{v.snippet.title}</Text></View>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f0f0f0' },
  header: { backgroundColor: '#008000', padding: 25, alignItems: 'center', borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
  pointsText: { color: '#FFD700', fontSize: 35, fontWeight: 'bold' },
  claimBtn: { backgroundColor: '#FFD700', padding: 12, borderRadius: 10, marginTop: 15, width: '80%', alignItems: 'center' },
  claimBtnText: { color: '#008000', fontWeight: 'bold' },
  playerWrapper: { padding: 10 },
  card: { flexDirection: 'row', backgroundColor: 'white', padding: 10, margin: 10, borderRadius: 10, elevation: 2, alignItems: 'center' },
  thumb: { width: 100, height: 60, marginRight: 10, borderRadius: 5 },
  vTitle: { fontSize: 13, fontWeight: 'bold' },
  listTitle: { fontSize: 18, fontWeight: 'bold', margin: 15 },
  input: { borderBottomWidth: 1, margin: 20, padding: 10, fontSize: 18 },
  btn: { backgroundColor: '#008000', padding: 15, margin: 20, alignItems: 'center', borderRadius: 10 },
  btnText: { color: 'white', fontWeight: 'bold' },
  title: { fontSize: 24, textAlign: 'center', marginTop: 50, fontWeight: 'bold' },
  referralSection: {
    backgroundColor: '#E8F5E9', // Light green background
    margin: 15,
    padding: 20,
    borderRadius: 15,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#4CAF50', // Green border
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  referralTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#388E3C', // Darker green
    marginBottom: 8,
  },
  referralSubtitle: {
    fontSize: 12,
    color: '#616161', // Grey text
    textAlign: 'center',
    marginBottom: 15,
  },
  shareButton: {
    backgroundColor: '#4CAF50', // Green button
    paddingVertical: 10,
    paddingHorizontal: 25,
    borderRadius: 25,
    elevation: 2,
  },
  shareButtonText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 14,
  },
});
