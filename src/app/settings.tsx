import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { ReminderList } from '@/components/reminders';
import { NumberStepper } from '@/components/stepper';
import { Button, Card, IconButton, Screen, SectionHeader, Text } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  isExpoGoAndroid,
  notificationsSupported,
  requestNotificationPermission,
  sendTestNotification,
} from '@/lib/notifications';
import { splitMacros } from '@/lib/stats';
import {
  bmi,
  bmiCategory,
  cmToIn,
  formatFeetInches,
  formatWeight,
  hasTargetWeight,
  kgToLb,
  WEIGHT_GOALS,
} from '@/lib/targets';
import type { BodyProfile, Goals, Settings } from '@/lib/types';
import { useApp } from '@/store/app-store';

function profileSummary(p: BodyProfile) {
  const height = p.heightUnit === 'in' ? formatFeetInches(cmToIn(p.heightCm)) : `${Math.round(p.heightCm)} cm`;
  const weight = p.weightUnit === 'lb' ? `${Math.round(kgToLb(p.weightKg))} lbs` : `${Math.round(p.weightKg)} kg`;
  const gender = p.gender[0].toUpperCase() + p.gender.slice(1);
  return `${gender} · ${p.age} yrs · ${height} · ${weight}`;
}

function ToggleRow({
  title,
  subtitle,
  value,
  onChange,
}: {
  title: string;
  subtitle: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text variant="label">{title}</Text>
        <Text variant="caption" color="textSecondary">
          {subtitle}
        </Text>
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: theme.success }} />
    </View>
  );
}

export default function SettingsScreen() {
  const theme = useTheme();
  const { settings, updateSettings, resetAll } = useApp();
  const [confirmReset, setConfirmReset] = useState(false);
  const [testStatus, setTestStatus] = useState<string | null>(null);
  const goals = settings.goals;

  const setGoal = (patch: Partial<Goals>) => updateSettings({ goals: { ...goals, ...patch } });
  const setReminders = (patch: Partial<Settings['reminders']>) =>
    updateSettings({ reminders: { ...settings.reminders, ...patch } });

  const toggleNotification = async (turningOn: boolean, patch: Partial<Settings>) => {
    if (turningOn) await requestNotificationPermission();
    await updateSettings(patch);
  };

  return (
    <Screen bottomInset={Spacing.five}>
      <View style={styles.topBar}>
        <IconButton
          icon="left"
          label="Back"
          size={40}
          background={theme.card}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
        <Text variant="title">Settings</Text>
      </View>

      <SectionHeader title="Body & goal" />
      <Card>
        {settings.profile ? (
          <>
            <View style={styles.row}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="label">{profileSummary(settings.profile)}</Text>
                <Text variant="caption" color="textSecondary">
                  Goal: {WEIGHT_GOALS.find((g) => g.key === settings.profile?.goal)?.label}
                  {hasTargetWeight(settings.profile.goal) && settings.profile.targetWeightKg !== undefined
                    ? ` · Target ${formatWeight(settings.profile.targetWeightKg, settings.profile.weightUnit)}`
                    : ''}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text variant="number">{bmi(settings.profile.weightKg, settings.profile.heightCm).toFixed(1)}</Text>
                <Text
                  variant="caption"
                  color={bmiCategory(bmi(settings.profile.weightKg, settings.profile.heightCm)).color}>
                  BMI · {bmiCategory(bmi(settings.profile.weightKg, settings.profile.heightCm)).label}
                </Text>
              </View>
            </View>
            <Button
              title="Update & recalculate targets"
              variant="secondary"
              onPress={() => router.push('/welcome?step=profile')}
            />
          </>
        ) : (
          <>
            <Text variant="caption" color="textSecondary">
              Add your age, height, weight and goal to get calorie and macro targets made for you.
            </Text>
            <Button
              title="Calculate my targets"
              variant="secondary"
              onPress={() => router.push('/welcome?step=profile')}
            />
          </>
        )}
      </Card>

      <SectionHeader
        title="Daily goals"
        action={
          <Text variant="label" color="textSecondary" onPress={() => setGoal(splitMacros(goals.calories))}>
            Auto-split macros
          </Text>
        }
      />
      <Card>
        <NumberStepper
          label="Calories"
          unit="kcal"
          step={50}
          min={800}
          max={6000}
          color={theme.calories}
          value={goals.calories}
          onChange={(calories) => setGoal({ calories })}
        />
        <NumberStepper
          label="Protein"
          unit="g"
          step={5}
          max={500}
          color={theme.protein}
          value={goals.protein}
          onChange={(protein) => setGoal({ protein })}
        />
        <NumberStepper
          label="Carbs"
          unit="g"
          step={5}
          max={800}
          color={theme.carbs}
          value={goals.carbs}
          onChange={(carbs) => setGoal({ carbs })}
        />
        <NumberStepper
          label="Fat"
          unit="g"
          step={5}
          max={300}
          color={theme.fat}
          value={goals.fat}
          onChange={(fat) => setGoal({ fat })}
        />
        <NumberStepper
          label="Fiber"
          unit="g"
          step={1}
          max={100}
          color={theme.fiber}
          value={goals.fiber}
          onChange={(fiber) => setGoal({ fiber })}
        />
      </Card>

      <SectionHeader title="Notifications" />
      <Card>
        {!notificationsSupported && (
          <Text variant="caption" color="textSecondary">
            {isExpoGoAndroid
              ? 'Reminders need a development build on Android; Expo Go doesn’t include notifications.'
              : 'Notifications are available in the iOS and Android apps.'}
          </Text>
        )}
        <ToggleRow
          title="Meal reminders"
          subtitle="Nudges at the times you choose. Each is skipped on days you've already logged that meal."
          value={settings.reminders.enabled}
          onChange={(enabled) => toggleNotification(enabled, { reminders: { ...settings.reminders, enabled } })}
        />
        {settings.reminders.enabled && (
          <ReminderList reminders={settings.reminders.items} onChange={(items) => setReminders({ items })} />
        )}
        <ToggleRow
          title="Streak alerts"
          subtitle="Celebrate streaks and warn you before one breaks."
          value={settings.streakNotifications}
          onChange={(streakNotifications) => toggleNotification(streakNotifications, { streakNotifications })}
        />
        {notificationsSupported && (
          <Button
            title={testStatus ?? 'Send test notification'}
            icon="bell"
            variant="secondary"
            onPress={async () => {
              const ok = await sendTestNotification();
              setTestStatus(ok ? 'Arriving in 3 seconds…' : 'Permission denied');
              setTimeout(() => setTestStatus(null), 4000);
            }}
          />
        )}
      </Card>

      <SectionHeader title="About" />
      <Card>
        <Text variant="caption" color="textSecondary">
          Calorie and macro values from photos are AI estimates and can be off, especially for sauces, oils and mixed
          dishes. Adjust them before logging when something looks wrong. Your meals and goals are saved to your account
          and sync across your devices; meal photos stay on this device.
        </Text>
        <Button title="View intro again" variant="secondary" onPress={() => router.push('/welcome')} />
        <Button
          title={confirmReset ? 'Tap again to erase everything' : 'Reset all data'}
          icon="trash"
          variant="danger"
          onPress={async () => {
            if (!confirmReset) {
              setConfirmReset(true);
              setTimeout(() => setConfirmReset(false), 4000);
              return;
            }
            await resetAll();
            router.replace('/welcome');
          }}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
