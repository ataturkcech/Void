import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Design } from '../../theme/design';
import { useVoidDialogStore } from '../../store/useDialogStore';

export interface VoidDialogAction {
  label: string;
  onPress: () => void;
  tone?: 'cancel' | 'primary' | 'secondary' | 'danger';
}

export interface VoidDialogModalProps {
  visible: boolean;
  title: string;
  body: string;
  onDismiss: () => void;
  actions: VoidDialogAction[];
}

export function VoidDialogModal({
  visible,
  title,
  body,
  onDismiss,
  actions,
}: VoidDialogModalProps) {
  if (!visible) return null;

  const isStacked = actions.length > 2;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onDismiss}
    >
      <Pressable style={styles.backdrop} onPress={onDismiss}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <Text style={styles.title}>{title}</Text>
          <ScrollView
            style={styles.bodyScroll}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            <Text style={styles.body}>{body}</Text>
          </ScrollView>

          <View style={[styles.actions, isStacked && styles.actionsStacked]}>
            {actions.map((action, idx) => {
              const tone = action.tone ?? 'primary';
              return (
                <Pressable
                  key={`${action.label}-${idx}`}
                  style={({ pressed }) => [
                    styles.btn,
                    !isStacked && styles.btnRow,
                    tone === 'cancel' && styles.cancelBtn,
                    tone === 'secondary' && styles.secondaryBtn,
                    tone === 'primary' && styles.primaryBtn,
                    tone === 'danger' && styles.dangerBtn,
                    pressed && { opacity: 0.85 },
                  ]}
                  onPress={action.onPress}
                  accessibilityRole="button"
                  accessibilityLabel={action.label}
                >
                  <Text
                    style={[
                      styles.btnText,
                      tone === 'cancel' && styles.cancelText,
                      tone === 'secondary' && styles.secondaryText,
                      tone === 'primary' && styles.primaryText,
                      tone === 'danger' && styles.dangerText,
                    ]}
                  >
                    {action.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function VoidDialogHost() {
  const current = useVoidDialogStore((s) => s.current);
  const close = useVoidDialogStore((s) => s.close);

  if (!current) return null;

  return (
    <VoidDialogModal
      visible={true}
      title={current.title}
      body={current.body}
      onDismiss={() => {
        const cb = current.onDismiss;
        close();
        cb?.();
      }}
      actions={current.actions.map((a) => ({
        ...a,
        onPress: () => {
          close();
          a.onPress();
        },
      }))}
    />
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.70)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 22,
  },
  sheet: {
    width: '100%',
    maxWidth: 356,
    maxHeight: '82%',
    backgroundColor: '#161616',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.055)',
    padding: 22,
    gap: 14,
  },
  title: {
    fontFamily: Design.fonts.semibold,
    fontSize: 18,
    color: '#FCFBFD',
    letterSpacing: -0.3,
  },
  bodyScroll: {
    flexGrow: 0,
  },
  body: {
    fontFamily: Design.fonts.regular,
    fontSize: 14,
    color: '#A6A1A1',
    lineHeight: 20,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  actionsStacked: {
    flexDirection: 'column',
    gap: 8,
  },
  btn: {
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnRow: {
    flex: 1,
  },
  cancelBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  secondaryBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  primaryBtn: {
    backgroundColor: '#FCFBFD',
  },
  dangerBtn: {
    backgroundColor: '#E05353',
  },
  btnText: {
    fontFamily: Design.fonts.semibold,
    fontSize: 13.5,
  },
  cancelText: {
    fontFamily: Design.fonts.medium,
    color: '#A6A1A1',
  },
  secondaryText: {
    color: '#FCFBFD',
  },
  primaryText: {
    color: '#080707',
  },
  dangerText: {
    color: '#FCFBFD',
  },
});
