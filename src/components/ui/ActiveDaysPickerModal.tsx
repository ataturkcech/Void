import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
} from 'react-native';
import { Design } from '../../theme/design';
import { VoidIcon } from './VoidIcon';
import { VoidBottomSheet } from './VoidBottomSheet';

interface ActiveDaysPickerModalProps {
  visible: boolean;
  selectedDays: number[];
  onClose: () => void;
  onSave: (newDays: number[]) => void;
}

const DAYS_DATA = [
  { dayIndex: 1, full: 'Monday' },
  { dayIndex: 2, full: 'Tuesday' },
  { dayIndex: 3, full: 'Wednesday' },
  { dayIndex: 4, full: 'Thursday' },
  { dayIndex: 5, full: 'Friday' },
  { dayIndex: 6, full: 'Saturday' },
  { dayIndex: 0, full: 'Sunday' },
];

export function ActiveDaysPickerModal({
  visible,
  selectedDays: initialDays,
  onClose,
  onSave,
}: ActiveDaysPickerModalProps) {
  const [days, setDays] = useState<number[]>(initialDays ?? [1, 2, 3, 4, 5]);
  const prevVisibleRef = useRef(false);

  useEffect(() => {
    if (visible && !prevVisibleRef.current) {
      setDays(initialDays ?? [1, 2, 3, 4, 5]);
    }
    prevVisibleRef.current = visible;
  }, [visible, initialDays]);

  const toggleDay = (dayIdx: number) => {
    setDays((prev) =>
      prev.includes(dayIdx) ? prev.filter((d) => d !== dayIdx) : [...prev, dayIdx],
    );
  };

  const isEveryDay = days.length === 7;
  const isWeekdays =
    days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d));
  const isWeekends =
    days.length === 2 && [0, 6].every((d) => days.includes(d));

  const togglePresetEveryDay = () => {
    if (isEveryDay) {
      setDays([]);
    } else {
      setDays([0, 1, 2, 3, 4, 5, 6]);
    }
  };

  const togglePresetWeekdays = () => {
    if (isWeekdays) {
      setDays([]);
    } else {
      setDays([1, 2, 3, 4, 5]);
    }
  };

  const togglePresetWeekends = () => {
    if (isWeekends) {
      setDays([]);
    } else {
      setDays([0, 6]);
    }
  };

  return (
    <VoidBottomSheet
      visible={visible}
      onClose={onClose}
      sheetStyle={styles.sheetInner}
    >
      {({ dismiss, dragHandlers }) => {
        const handleDismiss = () => dismiss();
        const handleSave = () => {
          const sorted = [...days].sort((a, b) => a - b);
          dismiss(() => {
            onSave(sorted);
            onClose();
          });
        };

        return (
          <>
            <View style={styles.dragArea} {...dragHandlers}>
              <View style={styles.header}>
                <View style={styles.headerTitleCol}>
                  <Text style={styles.title}>Active days</Text>
                  <Text style={styles.subtitle}>
                    Choose days when focus schedule will automatically run
                  </Text>
                </View>
                <Pressable onPress={handleDismiss} style={styles.closeBtn} hitSlop={12}>
                  <VoidIcon name="x" size={18} color="rgba(255, 255, 255, 0.7)" />
                </Pressable>
              </View>
            </View>

            {/* Quick Presets Row - Two-way clickable */}
            <View style={styles.presetsRow}>
              <Pressable
                onPress={togglePresetEveryDay}
                style={[styles.presetPill, isEveryDay && styles.presetPillActive]}
              >
                <Text style={[styles.presetText, isEveryDay && styles.presetTextActive]}>
                  Every day
                </Text>
              </Pressable>
              <Pressable
                onPress={togglePresetWeekdays}
                style={[styles.presetPill, isWeekdays && styles.presetPillActive]}
              >
                <Text style={[styles.presetText, isWeekdays && styles.presetTextActive]}>
                  Weekdays
                </Text>
              </Pressable>
              <Pressable
                onPress={togglePresetWeekends}
                style={[styles.presetPill, isWeekends && styles.presetPillActive]}
              >
                <Text style={[styles.presetText, isWeekends && styles.presetTextActive]}>
                  Weekends
                </Text>
              </Pressable>
            </View>

            {/* Days Grid - Clean list without Mon/Tue circles */}
            <View style={styles.daysList}>
              {DAYS_DATA.map(({ dayIndex, full }) => {
                const active = days.includes(dayIndex);
                return (
                  <Pressable
                    key={dayIndex}
                    onPress={() => toggleDay(dayIndex)}
                    style={[styles.dayRow, active && styles.dayRowActive]}
                  >
                    <Text style={[styles.dayFullText, active && styles.dayFullTextActive]}>
                      {full}
                    </Text>
                    <View style={[styles.checkbox, active && styles.checkboxActive]}>
                      {active && <VoidIcon name="check" size={14} color={Design.colors.accent} strokeWidth={2.6} />}
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {/* Footer */}
            <View style={styles.footer}>
              <Pressable style={styles.cancelBtn} onPress={handleDismiss}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>

              <Pressable style={styles.saveBtn} onPress={handleSave}>
                <Text style={styles.saveText}>Confirm</Text>
              </Pressable>
            </View>
          </>
        );
      }}
    </VoidBottomSheet>
  );
}

const styles = StyleSheet.create({
  sheetInner: {
    paddingHorizontal: Design.spacing.xl,
    alignItems: 'center',
  },
  dragArea: {
    width: '100%',
    alignItems: 'center',
    paddingBottom: 4,
  },
  header: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  headerTitleCol: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: Design.colors.text,
    fontFamily: Design.fonts.bold,
    fontSize: 20,
    letterSpacing: -0.4,
  },
  subtitle: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.regular,
    fontSize: 12.5,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.055)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginTop: Design.spacing.md,
    marginBottom: Design.spacing.sm,
    width: '100%',
  },
  presetPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetPillActive: {
    backgroundColor: `${Design.colors.accent}24`,
    borderColor: `${Design.colors.accent}66`,
  },
  presetText: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.medium,
    fontSize: 13,
  },
  presetTextActive: {
    color: Design.colors.accent,
    fontFamily: Design.fonts.semibold,
  },
  daysList: {
    width: '100%',
    gap: 6,
    marginVertical: Design.spacing.sm,
  },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: Design.radius.md,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.04)',
  },
  dayRowActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderColor: 'rgba(255, 255, 255, 0.055)',
  },
  dayFullText: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.medium,
    fontSize: 14.5,
  },
  dayFullTextActive: {
    color: Design.colors.text,
    fontFamily: Design.fonts.semibold,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderColor: Design.colors.accent,
  },
  footer: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: Design.spacing.md,
  },
  cancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.055)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.medium,
    fontSize: 14,
  },
  saveBtn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: `${Design.colors.accent}24`,
    borderWidth: 1,
    borderColor: `${Design.colors.accent}66`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: {
    color: Design.colors.text,
    fontFamily: Design.fonts.semibold,
    fontSize: 14,
  },
});
