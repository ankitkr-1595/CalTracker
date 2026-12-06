import { CameraView, useCameraPermissions, type CameraType } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, IconButton, Text } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useApp } from '@/store/app-store';

const OVERLAY = 'rgba(255,255,255,0.18)';

export default function CaptureScreen() {
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<CameraView>(null);
  const { setPendingPhotoUri } = useApp();
  // Set when scanning a meal for an earlier day.
  const { date, meal } = useLocalSearchParams<{ date?: string; meal?: string }>();
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>('back');
  const [torch, setTorch] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  const goToReview = (uri: string) => {
    setPendingPhotoUri(uri);
    const query = [date && `date=${date}`, meal && `meal=${meal}`].filter(Boolean).join('&');
    router.replace(query ? `/review?${query}` : '/review');
  };

  const takePhoto = async () => {
    if (!cameraRef.current || busy) return;
    setBusy(true);
    try {
      if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.5 });
      if (photo?.uri) goToReview(photo.uri);
    } finally {
      setBusy(false);
    }
  };

  const pickFromLibrary = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.5 });
    if (!result.canceled && result.assets[0]) goToReview(result.assets[0].uri);
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const topBar = (
    <View style={[styles.topBar, { paddingTop: insets.top + Spacing.two }]}>
      <IconButton icon="close" label="Close" color="#fff" background={OVERLAY} onPress={close} />
      <Text variant="heading" style={{ color: '#fff' }}>
        Scan food
      </Text>
      {permission?.granted ? (
        <IconButton
          icon={torch ? 'flashOn' : 'flashOff'}
          label="Toggle flash"
          color="#fff"
          background={OVERLAY}
          onPress={() => setTorch((t) => !t)}
        />
      ) : (
        <View style={{ width: 44 }} />
      )}
    </View>
  );

  if (!permission) return <View style={styles.root} />;

  if (!permission.granted) {
    return (
      <View style={styles.root}>
        {topBar}
        <View style={styles.permission}>
          <Text variant="title" style={{ color: '#fff', textAlign: 'center' }}>
            Snap your meal
          </Text>
          <Text style={{ color: '#bbb', textAlign: 'center' }}>
            Allow camera access to photograph your food. AI estimates the calories and macros in seconds.
          </Text>
          <Button
            title="Allow camera"
            icon="camera"
            variant="secondary"
            onPress={requestPermission}
            style={{ alignSelf: 'stretch' }}
          />
          <Button
            title="Choose from library"
            icon="gallery"
            variant="secondary"
            onPress={pickFromLibrary}
            style={{ alignSelf: 'stretch' }}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing={facing}
        enableTorch={torch}
        onCameraReady={() => setReady(true)}
      />
      {topBar}

      <View pointerEvents="none" style={styles.frameWrap}>
        <View style={styles.frame}>
          <View style={[styles.corner, { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4 }]} />
          <View style={[styles.corner, { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4 }]} />
          <View style={[styles.corner, { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4 }]} />
          <View style={[styles.corner, { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4 }]} />
        </View>
        <Text variant="label" style={styles.hint}>
          Fit the whole plate in the frame
        </Text>
      </View>

      <View style={[styles.controls, { paddingBottom: insets.bottom + Spacing.four }]}>
        <IconButton
          icon="gallery"
          label="Choose from library"
          color="#fff"
          background={OVERLAY}
          size={52}
          onPress={pickFromLibrary}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Take photo"
          disabled={!ready || busy}
          onPress={takePhoto}
          style={({ pressed }) => [
            styles.shutter,
            { opacity: ready ? 1 : 0.5, transform: [{ scale: pressed ? 0.92 : 1 }] },
          ]}>
          <View style={styles.shutterInner} />
        </Pressable>
        <IconButton
          icon="flip"
          label="Flip camera"
          color="#fff"
          background={OVERLAY}
          size={52}
          onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
  },
  permission: {
    flex: 1,
    justifyContent: 'center',
    padding: Spacing.four,
    gap: Spacing.three,
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },
  frameWrap: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
  frame: { width: '78%', maxWidth: 420, aspectRatio: 1 },
  corner: { position: 'absolute', width: 36, height: 36, borderColor: '#fff', borderRadius: 6 },
  hint: {
    color: '#fff',
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
    borderRadius: Radius.pill,
    overflow: 'hidden',
  },
  controls: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
  },
  shutter: {
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 5,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 62, height: 62, borderRadius: 31, backgroundColor: '#fff' },
});
