import { SymbolView, type SymbolViewProps } from 'expo-symbols';

// SF Symbols on iOS, Material Symbols on Android and web.
const ICONS = {
  home: { ios: 'house.fill', android: 'home', web: 'home' },
  progress: { ios: 'chart.bar.fill', android: 'bar_chart', web: 'bar_chart' },
  settings: { ios: 'gearshape.fill', android: 'settings', web: 'settings' },
  profile: { ios: 'person.crop.circle.fill', android: 'account_circle', web: 'account_circle' },
  camera: { ios: 'camera.fill', android: 'photo_camera', web: 'photo_camera' },
  flame: { ios: 'flame.fill', android: 'local_fire_department', web: 'local_fire_department' },
  plus: { ios: 'plus', android: 'add', web: 'add' },
  minus: { ios: 'minus', android: 'remove', web: 'remove' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  gallery: { ios: 'photo.on.rectangle', android: 'photo_library', web: 'photo_library' },
  flashOn: { ios: 'bolt.fill', android: 'flash_on', web: 'flash_on' },
  flashOff: { ios: 'bolt.slash.fill', android: 'flash_off', web: 'flash_off' },
  flip: { ios: 'arrow.triangle.2.circlepath.camera', android: 'flip_camera_ios', web: 'flip_camera_ios' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  mail: { ios: 'envelope.fill', android: 'mail', web: 'mail' },
  lock: { ios: 'lock.fill', android: 'lock', web: 'lock' },
  eye: { ios: 'eye', android: 'visibility', web: 'visibility' },
  eyeOff: { ios: 'eye.slash', android: 'visibility_off', web: 'visibility_off' },
  logout: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' },
  trash: { ios: 'trash', android: 'delete', web: 'delete' },
  left: { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' },
  right: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  up: { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' },
  history: { ios: 'clock.arrow.circlepath', android: 'history', web: 'history' },
  undo: { ios: 'arrow.uturn.backward', android: 'undo', web: 'undo' },
  down: { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' },
  food: { ios: 'fork.knife', android: 'restaurant', web: 'restaurant' },
  bell: { ios: 'bell.fill', android: 'notifications', web: 'notifications' },
  edit: { ios: 'pencil', android: 'edit', web: 'edit' },
  sparkles: { ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' },
  trophy: { ios: 'trophy.fill', android: 'emoji_events', web: 'emoji_events' },
  calendar: { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' },
  target: { ios: 'scope', android: 'target', web: 'target' },
} as const satisfies Record<string, SymbolViewProps['name']>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color: string }) {
  return <SymbolView name={ICONS[name]} size={size} tintColor={color} />;
}
