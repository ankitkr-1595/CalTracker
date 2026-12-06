import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from './icon';
import { LogoMark } from './logo';
import { noWebOutline } from './stepper';
import { IconButton, Text } from './ui';

import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
export const MIN_PASSWORD = 8;

/** Shared frame for the sign-in screens: logo, title, form, pinned footer. */
export function AuthLayout({
  title,
  subtitle,
  onBack,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + Spacing.three, paddingBottom: insets.bottom + Spacing.four },
        ]}>
        <View style={styles.top}>
          {onBack ? (
            <IconButton icon="left" label="Back" size={40} background={theme.card} onPress={onBack} />
          ) : (
            <LogoMark size={44} />
          )}
        </View>
        <Animated.View entering={FadeInDown.duration(350)} style={{ gap: Spacing.two }}>
          <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
          {subtitle && (
            <Text variant="body" color="textSecondary">
              {subtitle}
            </Text>
          )}
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(80).duration(350)} style={{ gap: Spacing.three }}>
          {children}
        </Animated.View>
        <View style={{ flex: 1 }} />
        {footer && <View style={styles.footer}>{footer}</View>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Labelled input with an icon; password fields get a show/hide toggle. */
export function AuthField({
  label,
  icon,
  value,
  onChangeText,
  placeholder,
  secure,
  error,
  hint,
  autoComplete,
  onSubmitEditing,
  autoFocus,
}: {
  label: string;
  icon: IconName;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  secure?: boolean;
  error?: string | null;
  hint?: string;
  autoComplete?: 'email' | 'password' | 'new-password';
  onSubmitEditing?: () => void;
  autoFocus?: boolean;
}) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const borderColor = error ? theme.danger : focused ? theme.text : theme.border;
  return (
    <View style={{ gap: 6 }}>
      <Text variant="label">{label}</Text>
      <View style={[styles.field, { backgroundColor: theme.card, borderColor }]}>
        <Icon name={icon} size={18} color={theme.textSecondary} />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder}
          placeholderTextColor={theme.textSecondary}
          accessibilityLabel={label}
          secureTextEntry={secure && hidden}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={autoComplete}
          // Lets iCloud Keychain, Google and browser password managers offer to save and fill.
          importantForAutofill="yes"
          keyboardType={autoComplete === 'email' ? 'email-address' : 'default'}
          textContentType={
            autoComplete === 'email' ? 'username' : autoComplete === 'new-password' ? 'newPassword' : 'password'
          }
          returnKeyType={onSubmitEditing ? 'go' : 'next'}
          onSubmitEditing={onSubmitEditing}
          autoFocus={autoFocus}
          style={[styles.input, noWebOutline, { color: theme.text }]}
        />
        {secure && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
            hitSlop={10}
            onPress={() => setHidden((h) => !h)}>
            <Icon name={hidden ? 'eye' : 'eyeOff'} size={18} color={theme.textSecondary} />
          </Pressable>
        )}
      </View>
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" color="textSecondary">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

/** Banner for success or error messages on the auth screens. */
export function AuthNotice({ tone, children }: { tone: 'error' | 'success' | 'info'; children: ReactNode }) {
  const theme = useTheme();
  const color = tone === 'error' ? theme.danger : tone === 'success' ? theme.success : theme.textSecondary;
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.notice, { backgroundColor: theme.cardMuted, borderLeftColor: color }]}>
      <Text variant="label" style={{ color: tone === 'info' ? theme.text : color }}>
        {children}
      </Text>
    </View>
  );
}

/** "Already have an account? Log in" style footer line. */
export function AuthSwitch({ prompt, action, onPress }: { prompt: string; action: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} hitSlop={8} style={styles.switch}>
      <Text variant="body" color="textSecondary">
        {prompt}{' '}
        <Text variant="body" color="calories" style={{ fontWeight: '700' }}>
          {action}
        </Text>
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    gap: Spacing.four,
    paddingHorizontal: Spacing.four,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  top: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  title: { fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -1 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.md + 2,
    borderWidth: 1.5,
    minHeight: 56,
  },
  input: { flex: 1, fontSize: 16, fontWeight: '500', paddingVertical: Spacing.three },
  notice: { padding: Spacing.three, borderRadius: Radius.md, borderLeftWidth: 4 },
  footer: { gap: Spacing.three, alignItems: 'center' },
  switch: { alignSelf: 'center', paddingVertical: Spacing.one },
});
