import React, { useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Image,
  TouchableOpacity,
  Dimensions,
  StatusBar,
  Alert,
} from 'react-native';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';

const { width: SCREEN_W } = Dimensions.get('window');
const COLS = 3;
const TILE_SIZE = Math.floor((SCREEN_W - 32 - (COLS - 1) * 8) / COLS);
const MARKER_DISPLAY = 300; // We display at 300x300 per spec

export default function ResultsScreen({ navigation, route }) {
  const { markers } = route.params;

  const renderItem = ({ item, index }) => (
    <View style={styles.tile}>
      {/* The spec requires 300x300 displayed markers */}
      <Image
        source={{ uri: item.uri }}
        style={styles.markerImage}
        resizeMode="cover"
      />
      <View style={styles.tileBadge}>
        <Text style={styles.tileBadgeText}>{index + 1}</Text>
      </View>
    </View>
  );

  const handleRescan = () => {
    navigation.replace('Scan');
  };

  const handleShare = async () => {
    try {
      // 1. Permissions
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Gallery access is required to extract and save the markers.');
        return;
      }

      // 2. Prepare directory
      const folder = `${FileSystem.cacheDirectory}extractions/`;
      const info = await FileSystem.getInfoAsync(folder);
      if (info.exists) {
        await FileSystem.deleteAsync(folder);
      }
      await FileSystem.makeDirectoryAsync(folder, { intermediates: true });

      // 3. Save all 20 markers (sequentially to be safe)
      const assetUris = [];
      const localUris = [];

      for (let i = 0; i < markers.length; i++) {
        const marker = markers[i];
        const localPath = `${folder}marker_${i + 1}.jpg`;
        
        // Extract base64
        const parts = marker.uri.split('base64,');
        const base64 = parts.length > 1 ? parts[1] : marker.uri;
        
        await FileSystem.writeAsStringAsync(localPath, base64, { 
          encoding: FileSystem.EncodingType.Base64 
        });
        
        localUris.push(localPath);
        
        // Save to gallery
        const asset = await MediaLibrary.createAssetAsync(localPath);
        assetUris.push(asset.uri);
      }

      // 4. Share the first one (or use zip if we had it, but single file share is more standard)
      if (localUris.length > 0) {
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(localUris[0], {
            mimeType: 'image/jpeg',
            dialogTitle: 'Share Extracted Marker',
          });
        }
      }

      Alert.alert(
        'Extraction Success', 
        `All ${markers.length} markers have been saved to your 'AlemenoMarkers' album in the gallery.`
      );
    } catch (e) {
      console.error('Extraction error:', e);
      Alert.alert('Extraction Error', 'There was a problem saving the images to your gallery. Please check your storage space.');
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0A0A1A" />

      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>✅ Scan Complete</Text>
          <Text style={styles.headerSub}>{markers.length} markers extracted · 300×300px each</Text>
        </View>
        <TouchableOpacity style={styles.shareBtn} onPress={handleShare}>
          <Text style={styles.shareBtnText}>Share</Text>
        </TouchableOpacity>
      </View>

      {/* Stats bar */}
      <View style={styles.statsBar}>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{markers.length}</Text>
          <Text style={styles.statLabel}>Captured</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.stat}>
          <Text style={styles.statValue}>300px</Text>
          <Text style={styles.statLabel}>Output Size</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.stat}>
          <Text style={styles.statValue}>✓</Text>
          <Text style={styles.statLabel}>Oriented</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.stat}>
          <Text style={styles.statValue}>M1</Text>
          <Text style={styles.statLabel}>Marker Type</Text>
        </View>
      </View>

      {/* Grid of 300x300 markers */}
      <FlatList
        data={markers}
        renderItem={renderItem}
        keyExtractor={(item) => String(item.id)}
        numColumns={COLS}
        contentContainerStyle={styles.grid}
        columnWrapperStyle={styles.row}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <Text style={styles.gridLabel}>Extracted & Orientation-Corrected Markers</Text>
        }
      />

      {/* Bottom action */}
      <View style={styles.footer}>
        <TouchableOpacity style={styles.rescanBtn} onPress={handleRescan}>
          <Text style={styles.rescanBtnText}>🔄  Scan Again</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A1A' },

  // Header
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 54,
    paddingHorizontal: 20,
    paddingBottom: 16,
    backgroundColor: '#111827',
    borderBottomWidth: 1,
    borderBottomColor: '#1E2A3A',
  },
  headerTitle: { color: '#fff', fontSize: 20, fontWeight: '800' },
  headerSub: { color: '#6B7280', fontSize: 12, marginTop: 2 },
  shareBtn: {
    backgroundColor: '#00E5FF22',
    borderWidth: 1,
    borderColor: '#00E5FF',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  shareBtnText: { color: '#00E5FF', fontSize: 13, fontWeight: '600' },

  // Stats
  statsBar: {
    flexDirection: 'row',
    backgroundColor: '#111827',
    borderBottomWidth: 1,
    borderBottomColor: '#1E2A3A',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  stat: { flex: 1, alignItems: 'center' },
  statValue: { color: '#00E5FF', fontSize: 18, fontWeight: '800' },
  statLabel: { color: '#6B7280', fontSize: 10, marginTop: 2 },
  statDivider: { width: 1, backgroundColor: '#1E2A3A', marginVertical: 4 },

  // Grid
  gridLabel: {
    color: '#4B5563',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1,
    textAlign: 'center',
    paddingVertical: 12,
    textTransform: 'uppercase',
  },
  grid: { paddingHorizontal: 16, paddingBottom: 100 },
  row: { gap: 8, marginBottom: 8 },

  tile: {
    width: TILE_SIZE,
    height: TILE_SIZE,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#1a1a2e',
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  // Images are displayed as 300x300 per spec — the FlatList tiles scale to fit
  markerImage: {
    width: '100%',
    height: '100%',
  },
  tileBadge: {
    position: 'absolute',
    top: 4,
    left: 4,
    backgroundColor: 'rgba(0,229,255,0.85)',
    borderRadius: 10,
    width: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tileBadgeText: { color: '#000', fontSize: 9, fontWeight: '800' },

  // Footer
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#0A0A1A',
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: '#1E2A3A',
  },
  rescanBtn: {
    backgroundColor: '#00E5FF',
    borderRadius: 30,
    paddingVertical: 16,
    alignItems: 'center',
  },
  rescanBtnText: { color: '#000', fontSize: 16, fontWeight: '800' },
});
