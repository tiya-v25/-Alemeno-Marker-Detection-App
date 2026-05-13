import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Dimensions,
  StatusBar,
  Animated,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImageManipulator from 'expo-image-manipulator';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import DetectionProcessor from '../components/DetectionProcessor';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');
const TARGET = 20;

export default function ScanScreen({ navigation }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [markers, setMarkers] = useState([]);
  const [scanning, setScanning] = useState(false);
  const [status, setStatus] = useState('Point camera at Marker');
  const [facing, setFacing] = useState('back');

  const cameraRef = useRef(null);
  const detectorRef = useRef(null);
  const isProcessing = useRef(false);

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Pulse animation for scanning indicator
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.15, duration: 700, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
      ])
    );
    if (scanning) pulse.start();
    else pulse.stop();
    return () => pulse.stop();
  }, [scanning]);

  useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: markers.length / TARGET,
      duration: 400,
      useNativeDriver: false,
    }).start();
  }, [markers.length]);

  if (!permission) return <View style={styles.container} />;

  if (!permission.granted) {
    return (
      <View style={styles.permContainer}>
        <Text style={styles.permTitle}>📷 Camera Access Needed</Text>
        <Text style={styles.permText}>This app needs camera access to detect markers.</Text>
        <TouchableOpacity style={styles.permBtn} onPress={requestPermission}>
          <Text style={styles.permBtnText}>Grant Permission</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const captureAndDetect = async () => {
    if (isProcessing.current || !cameraRef.current || !detectorRef.current) return;
    isProcessing.current = true;
    setScanning(true);
    setStatus('Processing frame...');

    try {
      // Take picture at high resolution
      const photo = await cameraRef.current.takePictureAsync({
        quality: 1,
        base64: false,
        skipProcessing: false,
      });

      // Resize to ~2200px (within 2000-3000 requirement) for processing
      const resized = await ImageManipulator.manipulateAsync(
        photo.uri,
        [{ resize: { width: 2200 } }],
        { compress: 0.9, format: ImageManipulator.SaveFormat.JPEG, base64: true }
      );

      const base64 = `data:image/jpeg;base64,${resized.base64}`;

      setStatus('Detecting marker...');
      const result = await detectorRef.current.detect(base64);

      if (result) {
        setMarkers(prev => {
          const updated = [...prev, { id: Date.now(), uri: result }];
          if (updated.length >= TARGET) {
            setTimeout(() => {
              navigation.replace('Results', { markers: updated });
            }, 500);
          }
          return updated;
        });
        setStatus(`✓ Marker captured! Keep scanning...`);
      } else {
        setStatus('No marker found — try again');
      }
    } catch (err) {
      console.warn('Capture error:', err);
      setStatus('Error — try again');
    } finally {
      isProcessing.current = false;
      setScanning(false);
    }
  };

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#000" />

      {/* Hidden detection processor at the bottom of JSX but behind overlay */}
      <DetectionProcessor ref={detectorRef} />

      {/* Camera */}
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFillObject}
        facing={facing}
      />

      {/* Viewfinder overlay */}
      <View 
        style={[styles.overlay, StyleSheet.absoluteFillObject]}
        pointerEvents="box-none"
      >
        {/* Corner brackets */}
        <View style={styles.viewfinder} pointerEvents="none">
          <View style={[styles.corner, styles.cornerTL]} />
          <View style={[styles.corner, styles.cornerTR]} />
          <View style={[styles.corner, styles.cornerBL]} />
          <View style={[styles.corner, styles.cornerBR]} />
          <Animated.View style={[styles.scanLine, { transform: [{ scaleX: pulseAnim }] }]} />
        </View>

        {/* Top HUD */}
        <View style={styles.hud} pointerEvents="none">
          <Text style={styles.hudTitle}>🔲 Marker Scanner</Text>
          <View style={styles.counter}>
            <Text style={styles.counterText}>
              {markers.length} / {TARGET}
            </Text>
            <Text style={styles.counterLabel}>markers collected</Text>
          </View>
        </View>

        {/* Progress bar */}
        <View style={styles.progressContainer} pointerEvents="none">
          <View style={styles.progressBg}>
            <Animated.View style={[styles.progressFill, { width: progressWidth }]} />
          </View>
          <Text style={styles.progressPct}>
            {Math.round((markers.length / TARGET) * 100)}%
          </Text>
        </View>

        {/* Status */}
        <View pointerEvents="none">
           <Text style={styles.statusText}>{status}</Text>
        </View>

        {/* Capture Button */}
        <TouchableOpacity
          style={[styles.captureBtn, scanning && styles.captureBtnDisabled]}
          onPress={captureAndDetect}
          disabled={scanning}
          activeOpacity={0.7}
        >
          <Animated.View style={[styles.captureBtnInner, { transform: [{ scale: pulseAnim }] }]}>
            <MaterialCommunityIcons 
               name={scanning ? "loading" : "camera-iris"} 
               size={44} 
               color={scanning ? "#555" : "#00E5FF"} 
            />
            <Text style={styles.captureBtnText}>{scanning ? 'Detecting...' : 'Capture'}</Text>
          </Animated.View>
        </TouchableOpacity>

        {/* Flip camera */}
        <TouchableOpacity
          style={styles.flipBtn}
          onPress={() => setFacing(f => f === 'back' ? 'front' : 'back')}
          activeOpacity={0.6}
        >
          <View style={styles.flipBtnInner}>
            <MaterialCommunityIcons name="camera-flip-outline" size={28} color="#aaa" />
            <Text style={styles.flipBtnText}>Flip</Text>
          </View>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const VIEWFINDER_SIZE = SCREEN_W * 0.72;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  camera: { flex: 1 },

  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 50,
    paddingBottom: 40,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },

  // HUD
  hud: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  hudTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 1,
  },
  counter: { alignItems: 'flex-end' },
  counterText: { color: '#00E5FF', fontSize: 28, fontWeight: '800' },
  counterLabel: { color: '#aaa', fontSize: 11, marginTop: -4 },

  // Progress
  progressContainer: {
    width: '88%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  progressBg: {
    flex: 1,
    height: 6,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#00E5FF',
    borderRadius: 3,
  },
  progressPct: { color: '#00E5FF', fontSize: 13, fontWeight: '700', minWidth: 38, textAlign: 'right' },

  // Viewfinder
  viewfinder: {
    width: VIEWFINDER_SIZE,
    height: VIEWFINDER_SIZE,
    justifyContent: 'center',
    alignItems: 'center',
  },
  corner: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderColor: '#00E5FF',
    borderWidth: 3,
  },
  cornerTL: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0 },
  cornerTR: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0 },
  cornerBL: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0 },
  cornerBR: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0 },
  scanLine: {
    width: '90%',
    height: 2,
    backgroundColor: 'rgba(0,229,255,0.6)',
    borderRadius: 1,
  },

  // Status
  statusText: {
    color: '#fff',
    fontSize: 14,
    textAlign: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
    overflow: 'hidden',
  },

  // Capture button
  captureBtn: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: 'rgba(0,229,255,0.15)',
    borderWidth: 3,
    borderColor: '#00E5FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureBtnDisabled: { borderColor: '#555', backgroundColor: 'rgba(100,100,100,0.2)' },
  captureBtnInner: { alignItems: 'center' },
  captureBtnIcon: { fontSize: 28 },
  captureBtnText: { color: '#fff', fontSize: 10, marginTop: 2, fontWeight: '600' },

  // Flip
  flipBtn: {
    position: 'absolute',
    bottom: 30,
    right: 24,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  flipBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  flipBtnText: { color: '#aaa', fontSize: 13, fontWeight: '600', marginLeft: 6 },

  // Permission
  permContainer: {
    flex: 1, backgroundColor: '#0A0A1A', justifyContent: 'center', alignItems: 'center', padding: 32,
  },
  permTitle: { color: '#fff', fontSize: 24, fontWeight: '700', marginBottom: 12 },
  permText: { color: '#aaa', fontSize: 15, textAlign: 'center', marginBottom: 32 },
  permBtn: {
    backgroundColor: '#00E5FF', paddingHorizontal: 32, paddingVertical: 14, borderRadius: 30,
  },
  permBtnText: { color: '#000', fontSize: 16, fontWeight: '700' },
});
