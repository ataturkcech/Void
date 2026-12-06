import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  TextInput,
  ScrollView,
} from 'react-native';
import { Design } from '../../theme/design';
import { useVoidStore } from '../../store/useVoidStore';

interface CustomOpeningReasonsModalProps {
  visible: boolean;
  onClose: () => void;
}

const DEFAULT_REASONS = [
  'Message someone',
  'Post something',
  'Check something specific',
  'Just checking',
];

export const CustomOpeningReasonsModal: React.FC<CustomOpeningReasonsModalProps> = ({
  visible,
  onClose,
}) => {
  const customOpeningReasons = useVoidStore(
    (s) => s.settings.customOpeningReasons ?? DEFAULT_REASONS
  );
  const updateSettings = useVoidStore((s) => s.updateSettings);

  const [newReason, setNewReason] = useState('');

  const handleAddReason = () => {
    const trimmed = newReason.trim();
    if (!trimmed) return;
    if (customOpeningReasons.includes(trimmed)) {
      setNewReason('');
      return;
    }
    const updated = [...customOpeningReasons, trimmed];
    updateSettings({ customOpeningReasons: updated });
    setNewReason('');
  };

  const handleRemoveReason = (reasonToRemove: string) => {
    const updated = customOpeningReasons.filter((r) => r !== reasonToRemove);
    updateSettings({
      customOpeningReasons: updated.length > 0 ? updated : DEFAULT_REASONS,
    });
  };

  const handleResetDefaults = () => {
    updateSettings({ customOpeningReasons: DEFAULT_REASONS });
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Custom opening reasons</Text>
              <Text style={styles.subtitle}>
                Reasons shown before pausing to reflect
              </Text>
            </View>
            <Pressable
              style={styles.closeBtn}
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Close"
            >
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>

          {/* Add Reason Input */}
          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              placeholder="Add custom reason..."
              placeholderTextColor="#A6A1A1"
              value={newReason}
              onChangeText={setNewReason}
              maxLength={40}
              returnKeyType="done"
              onSubmitEditing={handleAddReason}
            />
            <Pressable
              style={({ pressed }) => [
                styles.addBtn,
                pressed && { opacity: 0.8 },
                !newReason.trim() && { opacity: 0.4 },
              ]}
              onPress={handleAddReason}
              disabled={!newReason.trim()}
              accessibilityRole="button"
              accessibilityLabel="Add reason"
            >
              <Text style={styles.addBtnText}>Add</Text>
            </Pressable>
          </View>

          {/* Reasons List */}
          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {customOpeningReasons.map((reason) => (
              <View key={reason} style={styles.reasonRow}>
                <Text style={styles.reasonText}>{reason}</Text>
                <Pressable
                  style={styles.removeBtn}
                  onPress={() => handleRemoveReason(reason)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${reason}`}
                >
                  <Text style={styles.removeBtnText}>✕</Text>
                </Pressable>
              </View>
            ))}
          </ScrollView>

          {/* Reset / Footer */}
          <View style={styles.footer}>
            <Pressable
              style={styles.resetBtn}
              onPress={handleResetDefaults}
              accessibilityRole="button"
            >
              <Text style={styles.resetBtnText}>Reset to defaults</Text>
            </Pressable>
            <Pressable
              style={styles.doneBtn}
              onPress={onClose}
              accessibilityRole="button"
            >
              <Text style={styles.doneBtnText}>Done</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  sheet: {
    width: '100%',
    maxWidth: 380,
    maxHeight: '80%',
    backgroundColor: '#161616',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    padding: 20,
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  title: {
    fontFamily: Design.fonts.semibold,
    fontSize: 18,
    color: '#FCFBFD',
  },
  subtitle: {
    fontFamily: Design.fonts.regular,
    fontSize: 12.5,
    color: '#A6A1A1',
    marginTop: 2,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: '#A6A1A1',
    fontSize: 13,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    height: 42,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    paddingHorizontal: 14,
    color: '#FCFBFD',
    fontSize: 14,
    fontFamily: Design.fonts.regular,
  },
  addBtn: {
    height: 42,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#8FA0FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: {
    fontFamily: Design.fonts.semibold,
    fontSize: 13,
    color: '#080707',
  },
  list: {
    maxHeight: 220,
  },
  listContent: {
    gap: 8,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  reasonText: {
    fontFamily: Design.fonts.medium,
    fontSize: 14,
    color: '#FCFBFD',
    flex: 1,
  },
  removeBtn: {
    padding: 4,
  },
  removeBtnText: {
    color: '#A6A1A1',
    fontSize: 12,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
  },
  resetBtn: {
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  resetBtnText: {
    fontFamily: Design.fonts.regular,
    fontSize: 13,
    color: '#A6A1A1',
  },
  doneBtn: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  doneBtnText: {
    fontFamily: Design.fonts.semibold,
    fontSize: 13,
    color: '#FCFBFD',
  },
});

