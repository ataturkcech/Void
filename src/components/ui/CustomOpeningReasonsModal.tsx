import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  Vibration,
  View,
} from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import Svg, { Path } from 'react-native-svg';
import { Check, GripVertical, Plus, RotateCcw, X } from 'lucide-react-native';
import { Design } from '../../theme/design';
import { DEFAULT_OPENING_REASON_RULES } from '../../types/void';
import { useVoidStore } from '../../store/useVoidStore';
import { useBlurTargetStore } from '../../store/useBlurTargetStore';
import { useBottomSheetPortalStore } from '../../store/useBottomSheetPortalStore';
import { AppBackground } from './AppBackground';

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

const ROW_HEIGHT = 48;
const ROW_GAP = 8;
const ROW_STEP = ROW_HEIGHT + ROW_GAP;
const HOLD_TO_DRAG_MS = 170;

const ENTER_EASE = Easing.bezier(0.22, 1, 0.36, 1);
const EXIT_EASE = Easing.bezier(0.32, 0, 0.67, 0.9);

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface DraggableReasonRowProps {
  reason: string;
  index: number;
  isHiddenForDrag: boolean;
  isEditing: boolean;
  editText: string;
  onChangeEditText: (text: string) => void;
  onStartEdit: () => void;
  onCommitEdit: () => void;
  onDragStart: (index: number, rect: Rect) => void;
  onDragMove: (dx: number, dy: number, moveX: number, moveY: number) => void;
  onDragEnd: () => void;
}

function DraggableReasonRow({
  reason,
  index,
  isHiddenForDrag,
  isEditing,
  editText,
  onChangeEditText,
  onStartEdit,
  onCommitEdit,
  onDragStart,
  onDragMove,
  onDragEnd,
}: DraggableReasonRowProps) {
  const rowRef = useRef<View>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragActiveRef = useRef(false);
  const cancelledByMoveRef = useRef(false);

  const callbacksRef = useRef({
    index,
    isEditing,
    onStartEdit,
    onDragStart,
    onDragMove,
    onDragEnd,
  });
  callbacksRef.current = {
    index,
    isEditing,
    onStartEdit,
    onDragStart,
    onDragMove,
    onDragEnd,
  };

  const clearHoldTimer = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const beginDrag = () => {
    if (dragActiveRef.current || callbacksRef.current.isEditing) return;
    dragActiveRef.current = true;
    if (!rowRef.current) {
      dragActiveRef.current = false;
      return;
    }
    rowRef.current.measureInWindow((x, y, width, height) => {
      if (
        !dragActiveRef.current ||
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        !Number.isFinite(width) ||
        !Number.isFinite(height) ||
        width <= 0 ||
        height <= 0
      ) {
        dragActiveRef.current = false;
        return;
      }
      callbacksRef.current.onDragStart(callbacksRef.current.index, {
        x,
        y,
        width,
        height,
      });
    });
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !callbacksRef.current.isEditing,
      onMoveShouldSetPanResponder: (_, gs) =>
        !callbacksRef.current.isEditing &&
        (dragActiveRef.current || Math.abs(gs.dy) > 4 || Math.abs(gs.dx) > 4),
      onPanResponderTerminationRequest: () => !dragActiveRef.current,
      onPanResponderGrant: (evt) => {
        dragActiveRef.current = false;
        cancelledByMoveRef.current = false;
        clearHoldTimer();

        const localX = evt.nativeEvent.locationX ?? 999;
        // Immediate drag if grabbed on the left handle; otherwise hold ~170ms anywhere on row
        if (localX <= 42) {
          beginDrag();
        } else {
          holdTimerRef.current = setTimeout(() => {
            if (!cancelledByMoveRef.current) {
              beginDrag();
            }
          }, HOLD_TO_DRAG_MS);
        }
      },
      onPanResponderMove: (_, gs) => {
        if (!dragActiveRef.current) {
          if (Math.abs(gs.dx) > 8 || Math.abs(gs.dy) > 8) {
            cancelledByMoveRef.current = true;
            clearHoldTimer();
          }
          return;
        }
        callbacksRef.current.onDragMove(gs.dx, gs.dy, gs.moveX, gs.moveY);
      },
      onPanResponderRelease: (_, gs) => {
        clearHoldTimer();
        if (dragActiveRef.current) {
          dragActiveRef.current = false;
          callbacksRef.current.onDragEnd();
          return;
        }
        if (Math.abs(gs.dx) < 6 && Math.abs(gs.dy) < 6 && !callbacksRef.current.isEditing) {
          callbacksRef.current.onStartEdit();
        }
      },
      onPanResponderTerminate: () => {
        clearHoldTimer();
        if (dragActiveRef.current) {
          dragActiveRef.current = false;
          callbacksRef.current.onDragEnd();
        }
      },
    })
  ).current;

  useEffect(() => clearHoldTimer, []);

  return (
    <View
      ref={rowRef}
      collapsable={false}
      style={[
        styles.reasonRow,
        isHiddenForDrag && styles.reasonRowPlaceholder,
      ]}
      {...(!isEditing ? panResponder.panHandlers : {})}
    >
      <View
        style={styles.dragHandle}
        accessibilityLabel={`Reorder ${reason}`}
        accessibilityHint="Hold and drag to reorder or drop in bin"
      >
        <GripVertical size={16} color="#A6A1A1" strokeWidth={2} />
      </View>

      {isEditing ? (
        <TextInput
          style={styles.inlineEditInput}
          value={editText}
          onChangeText={onChangeEditText}
          onSubmitEditing={onCommitEdit}
          onBlur={onCommitEdit}
          autoFocus
          maxLength={40}
          returnKeyType="done"
          selectionColor="#FCFBFD"
        />
      ) : (
        <View style={styles.reasonTextWrap}>
          <Text style={styles.reasonText} numberOfLines={1}>
            {reason}
          </Text>
        </View>
      )}
    </View>
  );
}

interface RedTrashBinProps {
  isOpen: boolean;
  binRef: React.RefObject<View | null>;
}

function RedTrashBin({ isOpen, binRef }: RedTrashBinProps) {
  const lidProgress = useSharedValue(0);
  const binScale = useSharedValue(1);

  useEffect(() => {
    lidProgress.value = withSpring(isOpen ? 1 : 0, {
      damping: 16,
      stiffness: 240,
      mass: 0.7,
    });
    binScale.value = withSpring(isOpen ? 1.12 : 1, {
      damping: 16,
      stiffness: 240,
      mass: 0.7,
    });
  }, [isOpen, lidProgress, binScale]);

  const containerAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: binScale.value }],
  }));

  const lidAnimStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -2.5 * lidProgress.value },
      { translateX: 2.5 * lidProgress.value },
      { rotate: `${-36 * lidProgress.value}deg` },
    ],
  }));

  return (
    <Animated.View
      ref={binRef as any}
      collapsable={false}
      style={[
        styles.redBinWrap,
        isOpen && styles.redBinWrapActive,
        containerAnimStyle,
      ]}
      accessibilityLabel="Drop here to delete reason"
    >
      <View style={styles.binIconBox}>
        {/* Animated Lid / Cover */}
        <Animated.View style={[styles.binLidLayer, lidAnimStyle]}>
          <Svg width={20} height={8} viewBox="0 0 20 8" fill="none">
            <Path
              d="M7.5 2.5V1.8C7.5 1.25 7.95 0.8 8.5 0.8H11.5C12.05 0.8 12.5 1.25 12.5 1.8V2.5M2.5 3.5H17.5"
              stroke="#EF4444"
              strokeWidth={1.9}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </Animated.View>

        {/* Bin Body */}
        <View style={styles.binBodyLayer}>
          <Svg width={20} height={15} viewBox="0 0 20 15" fill="none">
            <Path
              d="M4.2 1.5L5.1 12.2C5.18 13.15 5.97 13.88 6.92 13.88H13.08C14.03 13.88 14.82 13.15 14.9 12.2L15.8 1.5M8.2 4.8V10.5M11.8 4.8V10.5"
              stroke="#EF4444"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
      </View>
    </Animated.View>
  );
}

function CustomOpeningReasonsContent({
  visible,
  onClose,
}: CustomOpeningReasonsModalProps) {
  const blurTarget = useBlurTargetStore((s) => s.blurTarget);
  const customOpeningReasons = useVoidStore(
    (s) => s.settings.customOpeningReasons ?? DEFAULT_REASONS
  );
  const openingReasonRules = useVoidStore(
    (s) => s.settings.openingReasonRules ?? DEFAULT_OPENING_REASON_RULES
  );
  const updateSettings = useVoidStore((s) => s.updateSettings);

  const [isAdding, setIsAdding] = useState(false);
  const [newReason, setNewReason] = useState('');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editText, setEditText] = useState('');

  // Local ordered list while dragging for smooth live swaps
  const [reasonsDraft, setReasonsDraft] = useState<string[]>(customOpeningReasons);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [draggedText, setDraggedText] = useState<string>('');
  const [dragOriginRect, setDragOriginRect] = useState<Rect | null>(null);
  const [binLidOpen, setBinLidOpen] = useState(false);

  const binRef = useRef<View>(null);
  const binRectRef = useRef<Rect | null>(null);
  const addInputRef = useRef<TextInput>(null);

  const dragCurrentIndexRef = useRef<number | null>(null);
  const dragBaseOffsetYRef = useRef(0);
  const isOverBinRef = useRef(false);
  const isDeletingAnimRef = useRef(false);
  const reasonsDraftRef = useRef<string[]>(reasonsDraft);
  reasonsDraftRef.current = reasonsDraft;

  // Floating drag overlay shared values (unclipped at portalOverlay level)
  const floatX = useSharedValue(0);
  const floatY = useSharedValue(0);
  const floatScale = useSharedValue(1);
  const floatOpacity = useSharedValue(1);
  const isOverBinSV = useSharedValue(0);

  // Expandable '+' add button animation
  const addExpand = useSharedValue(0);

  useEffect(() => {
    if (draggingIndex === null && !isDeletingAnimRef.current) {
      setReasonsDraft(customOpeningReasons);
    }
  }, [customOpeningReasons, draggingIndex]);

  useEffect(() => {
    addExpand.value = withSpring(isAdding ? 1 : 0, {
      damping: 22,
      stiffness: 220,
      mass: 0.85,
    });
  }, [isAdding, addExpand]);

  const backdropOpacity = useSharedValue(0);
  const cardOpacity = useSharedValue(0);
  const cardScale = useSharedValue(0.95);
  const cardTranslateY = useSharedValue(16);

  const isClosingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const finishDismiss = useCallback(() => {
    isClosingRef.current = false;
    setEditingIndex(null);
    setDraggingIndex(null);
    setDragOriginRect(null);
    setIsAdding(false);
    setNewReason('');
    onCloseRef.current();
  }, []);

  const dismiss = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;

    cancelAnimation(backdropOpacity);
    cancelAnimation(cardOpacity);
    cancelAnimation(cardScale);
    cancelAnimation(cardTranslateY);

    backdropOpacity.value = withTiming(0, { duration: 220, easing: EXIT_EASE });
    cardScale.value = withTiming(0.96, { duration: 200, easing: EXIT_EASE });
    cardTranslateY.value = withTiming(12, { duration: 200, easing: EXIT_EASE });
    cardOpacity.value = withTiming(
      0,
      { duration: 200, easing: EXIT_EASE },
      (finished) => {
        if (finished) runOnJS(finishDismiss)();
      }
    );
  }, [backdropOpacity, cardOpacity, cardScale, cardTranslateY, finishDismiss]);

  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;

  useEffect(() => {
    if (!visible) return;
    isClosingRef.current = false;
    cancelAnimation(backdropOpacity);
    cancelAnimation(cardOpacity);
    cancelAnimation(cardScale);
    cancelAnimation(cardTranslateY);

    backdropOpacity.value = 0;
    cardOpacity.value = 0;
    cardScale.value = 0.95;
    cardTranslateY.value = 16;

    backdropOpacity.value = withTiming(1, { duration: 300, easing: ENTER_EASE });
    cardOpacity.value = withTiming(1, { duration: 260, easing: ENTER_EASE });
    cardScale.value = withSpring(1, { damping: 24, stiffness: 220, mass: 0.9 });
    cardTranslateY.value = withSpring(0, { damping: 24, stiffness: 220, mass: 0.9 });

    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      dismissRef.current();
      return true;
    });
    return () => sub.remove();
  }, [visible, backdropOpacity, cardOpacity, cardScale, cardTranslateY]);

  const handleOpenAddBox = () => {
    setEditingIndex(null);
    setIsAdding(true);
    setTimeout(() => {
      addInputRef.current?.focus();
    }, 80);
  };

  const handleAddReason = () => {
    const trimmed = newReason.trim();
    if (!trimmed) {
      setIsAdding(false);
      return;
    }
    if (!customOpeningReasons.includes(trimmed)) {
      const updated = [...customOpeningReasons, trimmed];
      updateSettings({ customOpeningReasons: updated });
    }
    setNewReason('');
    setIsAdding(false);
  };

  const handleStartEdit = (index: number) => {
    setIsAdding(false);
    setEditingIndex(index);
    setEditText(reasonsDraft[index] ?? '');
  };

  const handleCommitEdit = () => {
    if (editingIndex === null) return;
    const trimmed = editText.trim();
    const current = reasonsDraft[editingIndex];
    if (trimmed && trimmed !== current) {
      const duplicate = reasonsDraft.some((r, idx) => idx !== editingIndex && r === trimmed);
      if (!duplicate) {
        const updated = [...reasonsDraft];
        updated[editingIndex] = trimmed;
        const nextRules = { ...openingReasonRules };
        if (current && nextRules[current]) {
          nextRules[trimmed] = nextRules[current];
          delete nextRules[current];
        }
        updateSettings({ customOpeningReasons: updated, openingReasonRules: nextRules });
      }
    }
    setEditingIndex(null);
    setEditText('');
  };

  const handleResetDefaults = () => {
    setEditingIndex(null);
    setIsAdding(false);
    updateSettings({
      customOpeningReasons: DEFAULT_REASONS,
      openingReasonRules: DEFAULT_OPENING_REASON_RULES,
    });
  };

  const handleDragStart = useCallback(
    (index: number, rect: Rect) => {
      if (isDeletingAnimRef.current) return;
      setEditingIndex(null);
      setIsAdding(false);

      // Measure red bin position in window coordinates
      binRef.current?.measureInWindow((bx, by, bw, bh) => {
        if (
          Number.isFinite(bx) &&
          Number.isFinite(by) &&
          Number.isFinite(bw) &&
          Number.isFinite(bh) &&
          bw > 0 &&
          bh > 0
        ) {
          binRectRef.current = { x: bx, y: by, width: bw, height: bh };
        }
      });

      dragCurrentIndexRef.current = index;
      dragBaseOffsetYRef.current = 0;
      isOverBinRef.current = false;

      cancelAnimation(floatX);
      cancelAnimation(floatY);
      cancelAnimation(floatScale);
      cancelAnimation(floatOpacity);

      floatX.value = 0;
      floatY.value = 0;
      floatScale.value = withSpring(1.03, { damping: 20, stiffness: 260 });
      floatOpacity.value = 1;
      isOverBinSV.value = 0;

      setDraggedText(reasonsDraftRef.current[index] ?? '');
      setDragOriginRect(rect);
      setDraggingIndex(index);
      setBinLidOpen(false);

      try {
        Vibration.vibrate(10);
      } catch {}
    },
    [floatX, floatY, floatScale, floatOpacity, isOverBinSV]
  );

  const handleDragMove = useCallback(
    (dx: number, dy: number, moveX: number, moveY: number) => {
      const curIdx = dragCurrentIndexRef.current;
      if (curIdx === null) return;

      floatX.value = dx;
      floatY.value = dy;

      // Check hover over red bin (generous 24px padding around bin)
      const bin = binRectRef.current;
      let hoveringBin = false;
      if (bin && bin.width > 0) {
        const pad = 24;
        hoveringBin =
          moveX >= bin.x - pad &&
          moveX <= bin.x + bin.width + pad &&
          moveY >= bin.y - pad &&
          moveY <= bin.y + bin.height + pad;
      }

      if (hoveringBin !== isOverBinRef.current) {
        isOverBinRef.current = hoveringBin;
        isOverBinSV.value = hoveringBin ? 1 : 0;
        setBinLidOpen(hoveringBin);
        floatScale.value = withSpring(hoveringBin ? 0.78 : 1.03, {
          damping: 18,
          stiffness: 240,
        });
        try {
          Vibration.vibrate(hoveringBin ? 12 : 6);
        } catch {}
      }

      // Live reorder in list when not hovering over bin
      if (!hoveringBin) {
        const list = reasonsDraftRef.current;
        const relativeDy = dy - dragBaseOffsetYRef.current;

        if (relativeDy > ROW_STEP * 0.5 && curIdx < list.length - 1) {
          const nextList = [...list];
          const [moved] = nextList.splice(curIdx, 1);
          nextList.splice(curIdx + 1, 0, moved);
          reasonsDraftRef.current = nextList;
          setReasonsDraft(nextList);

          dragCurrentIndexRef.current = curIdx + 1;
          dragBaseOffsetYRef.current += ROW_STEP;
          setDraggingIndex(curIdx + 1);
          try {
            Vibration.vibrate(6);
          } catch {}
        } else if (relativeDy < -ROW_STEP * 0.5 && curIdx > 0) {
          const nextList = [...list];
          const [moved] = nextList.splice(curIdx, 1);
          nextList.splice(curIdx - 1, 0, moved);
          reasonsDraftRef.current = nextList;
          setReasonsDraft(nextList);

          dragCurrentIndexRef.current = curIdx - 1;
          dragBaseOffsetYRef.current -= ROW_STEP;
          setDraggingIndex(curIdx - 1);
          try {
            Vibration.vibrate(6);
          } catch {}
        }
      }
    },
    [floatX, floatY, floatScale]
  );

  const completeDeleteIntoBin = useCallback(
    (indexToDelete: number) => {
      const currentList = [...reasonsDraftRef.current];
      const deletedReason = currentList[indexToDelete];
      const filtered = currentList.filter((_, idx) => idx !== indexToDelete);
      const nextReasons = filtered.length > 0 ? filtered : DEFAULT_REASONS;
      const nextRules = { ...openingReasonRules };
      if (deletedReason && nextRules[deletedReason]) {
        delete nextRules[deletedReason];
      }

      isDeletingAnimRef.current = false;
      dragCurrentIndexRef.current = null;
      dragBaseOffsetYRef.current = 0;
      isOverBinRef.current = false;

      setDraggingIndex(null);
      setDragOriginRect(null);
      isOverBinSV.value = 0;
      setBinLidOpen(false);
      setReasonsDraft(nextReasons);
      updateSettings({ customOpeningReasons: nextReasons, openingReasonRules: nextRules });
    },
    [openingReasonRules, updateSettings]
  );

  const handleDragEnd = useCallback(() => {
    const curIdx = dragCurrentIndexRef.current;
    const list = reasonsDraftRef.current;

    if (isOverBinRef.current && curIdx !== null && list.length > 1 && dragOriginRect && binRectRef.current) {
      // Shrink reason into the red bin, then close cover!
      isDeletingAnimRef.current = true;
      const bin = binRectRef.current;
      const originCenterX = dragOriginRect.x + dragOriginRect.width / 2;
      const originCenterY = dragOriginRect.y + dragOriginRect.height / 2;
      const binCenterX = bin.x + bin.width / 2;
      const binCenterY = bin.y + bin.height / 2;

      const targetDx = binCenterX - originCenterX;
      const targetDy = binCenterY - originCenterY;

      try {
        Vibration.vibrate(16);
      } catch {}

      floatX.value = withTiming(targetDx, { duration: 210, easing: EXIT_EASE });
      floatY.value = withTiming(targetDy, { duration: 210, easing: EXIT_EASE });
      floatScale.value = withTiming(0.08, { duration: 210, easing: EXIT_EASE });
      floatOpacity.value = withTiming(
        0,
        { duration: 200, easing: EXIT_EASE },
        (finished) => {
          if (finished) {
            runOnJS(completeDeleteIntoBin)(curIdx);
          }
        }
      );
      return;
    }

    // Normal drop: commit reordered list
    const finalOrder = [...list];
    dragCurrentIndexRef.current = null;
    dragBaseOffsetYRef.current = 0;
    isOverBinRef.current = false;
    isOverBinSV.value = 0;
    setDraggingIndex(null);
    setDragOriginRect(null);
    setBinLidOpen(false);
    updateSettings({ customOpeningReasons: finalOrder });
  }, [completeDeleteIntoBin, dragOriginRect, floatOpacity, floatScale, floatX, floatY, updateSettings]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const cardStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.value,
    transform: [
      { translateY: cardTranslateY.value },
      { scale: cardScale.value },
    ],
  }));

  const floatingDragStyle = useAnimatedStyle(() => ({
    opacity: floatOpacity.value,
    borderColor: isOverBinSV.value > 0.5 ? 'rgba(239, 68, 68, 0.55)' : 'rgba(252, 251, 253, 0.18)',
    backgroundColor: isOverBinSV.value > 0.5 ? 'rgba(48, 22, 24, 0.96)' : 'rgba(32, 32, 36, 0.96)',
    transform: [
      { translateX: floatX.value },
      { translateY: floatY.value },
      { scale: floatScale.value },
    ],
  }));

  const expandedBoxStyle = useAnimatedStyle(() => ({
    opacity: addExpand.value,
    transform: [{ scaleX: 0.85 + 0.15 * addExpand.value }],
  }));

  if (!visible) return null;

  return (
    <View style={[StyleSheet.absoluteFill, styles.portalOverlay]}>
      <Animated.View style={[styles.backdrop, backdropStyle]}>
        <BlurView
          blurTarget={blurTarget}
          blurMethod={
            Platform.OS === 'android'
              ? blurTarget
                ? 'dimezisBlurView'
                : 'none'
              : undefined
          }
          intensity={18}
          blurReductionFactor={4}
          tint={Platform.OS === 'ios' ? 'systemChromeMaterialDark' : 'dark'}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.backdropScrim} />
        <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} />
      </Animated.View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.centerContainer}
        pointerEvents="box-none"
      >
        <Animated.View style={[styles.cardOuter, cardStyle]}>
          <AppBackground />

          <View style={styles.cardInner}>
            {/* Header */}
            <View style={styles.header}>
              <View style={styles.headerTextWrap}>
                <Text style={styles.title}>Opening reasons</Text>
                <Text style={styles.subtitle}>
                  Hold to drag or drop in bin · Tap text to edit
                </Text>
              </View>
              <Pressable
                style={styles.closeBtn}
                onPress={dismiss}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <X size={16} color="#A6A1A1" strokeWidth={2} />
              </Pressable>
            </View>

            {/* Reorderable & Inline-Editable Reasons List */}
            <ScrollView
              style={styles.list}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              scrollEnabled={draggingIndex === null}
              keyboardShouldPersistTaps="handled"
            >
              {reasonsDraft.map((reason, idx) => (
                <DraggableReasonRow
                  key={reason}
                  reason={reason}
                  index={idx}
                  isHiddenForDrag={draggingIndex === idx}
                  isEditing={editingIndex === idx}
                  editText={editText}
                  onChangeEditText={setEditText}
                  onStartEdit={() => handleStartEdit(idx)}
                  onCommitEdit={handleCommitEdit}
                  onDragStart={handleDragStart}
                  onDragMove={handleDragMove}
                  onDragEnd={handleDragEnd}
                />
              ))}
            </ScrollView>

            {/* Expandable Add Control: single '+' button that expands into typing box */}
            <View style={styles.addArea}>
              {isAdding ? (
                <Animated.View style={[styles.expandedInputRow, expandedBoxStyle]}>
                  <TextInput
                    ref={addInputRef}
                    style={styles.input}
                    placeholder="New opening reason..."
                    placeholderTextColor="#A6A1A1"
                    value={newReason}
                    onChangeText={setNewReason}
                    maxLength={40}
                    returnKeyType="done"
                    onSubmitEditing={handleAddReason}
                    onBlur={() => {
                      if (!newReason.trim()) setIsAdding(false);
                    }}
                    selectionColor="#FCFBFD"
                  />
                  <Pressable
                    style={({ pressed }) => [
                      styles.confirmAddBtn,
                      !newReason.trim() && styles.confirmAddBtnDisabled,
                      pressed && newReason.trim() && { opacity: 0.85 },
                    ]}
                    onPress={handleAddReason}
                    accessibilityRole="button"
                    accessibilityLabel={newReason.trim() ? 'Save reason' : 'Cancel adding'}
                  >
                    {newReason.trim() ? (
                      <Check size={17} color="#080707" strokeWidth={2.4} />
                    ) : (
                      <X size={16} color="#A6A1A1" strokeWidth={2} />
                    )}
                  </Pressable>
                </Animated.View>
              ) : (
                <Pressable
                  style={({ pressed }) => [styles.plusOnlyBtn, pressed && { opacity: 0.78 }]}
                  onPress={handleOpenAddBox}
                  accessibilityRole="button"
                  accessibilityLabel="Add opening reason"
                >
                  <Plus size={18} color="#FCFBFD" strokeWidth={2.2} />
                </Pressable>
              )}
            </View>

            {/* Footer: Red Bin on left, Done + Icon-only Reset on right */}
            <View style={styles.footer}>
              <RedTrashBin isOpen={binLidOpen} binRef={binRef} />

              <View style={styles.footerRight}>
                <Pressable
                  style={({ pressed }) => [styles.doneBtn, pressed && { opacity: 0.88 }]}
                  onPress={dismiss}
                  accessibilityRole="button"
                  accessibilityLabel="Done"
                >
                  <Text style={styles.doneBtnText}>Done</Text>
                </Pressable>

                <Pressable
                  style={({ pressed }) => [styles.resetBtn, pressed && { opacity: 0.7 }]}
                  onPress={handleResetDefaults}
                  accessibilityRole="button"
                  accessibilityLabel="Reset to defaults"
                >
                  <RotateCcw size={16} color="#A6A1A1" strokeWidth={2} />
                </Pressable>
              </View>
            </View>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>

      {/* Unclipped floating drag overlay at portal root */}
      {draggingIndex !== null && dragOriginRect && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.floatingDragRow,
            {
              left: dragOriginRect.x,
              top: dragOriginRect.y,
              width: dragOriginRect.width,
              height: dragOriginRect.height,
            },
            floatingDragStyle,
          ]}
        >
          <View style={styles.dragHandle}>
            <GripVertical size={16} color="#FCFBFD" strokeWidth={2} />
          </View>
          <View style={styles.reasonTextWrap}>
            <Text style={styles.reasonText} numberOfLines={1}>
              {draggedText}
            </Text>
          </View>
        </Animated.View>
      )}
    </View>
  );
}

export const CustomOpeningReasonsModal: React.FC<CustomOpeningReasonsModalProps> = (props) => {
  const portalId = useId();
  const mount = useBottomSheetPortalStore((s) => s.mount);
  const unmount = useBottomSheetPortalStore((s) => s.unmount);

  useEffect(() => {
    if (props.visible) {
      mount(portalId, <CustomOpeningReasonsContent {...props} />);
    } else {
      unmount(portalId);
    }
  });

  useEffect(() => {
    return () => unmount(portalId);
  }, [portalId, unmount]);

  return null;
};

const styles = StyleSheet.create({
  portalOverlay: {
    flex: 1,
    zIndex: 1100,
    elevation: 24,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  backdropScrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(4, 4, 6, 0.42)',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  cardOuter: {
    width: '100%',
    maxWidth: 388,
    maxHeight: '84%',
    backgroundColor: '#080707',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(242, 244, 248, 0.055)',
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.45,
    shadowRadius: 28,
    elevation: 20,
  },
  cardInner: {
    padding: 20,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  headerTextWrap: {
    flex: 1,
  },
  title: {
    fontFamily: Design.fonts.semibold,
    fontSize: 19,
    color: '#FCFBFD',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontFamily: Design.fonts.regular,
    fontSize: 12.5,
    color: '#A6A1A1',
    marginTop: 3,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    maxHeight: 268,
  },
  listContent: {
    gap: ROW_GAP,
    paddingVertical: 2,
  },
  reasonRow: {
    height: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    gap: 8,
  },
  reasonRowPlaceholder: {
    opacity: 0.14,
  },
  floatingDragRow: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    backgroundColor: 'rgba(32, 32, 36, 0.96)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(252, 251, 253, 0.18)',
    gap: 8,
    zIndex: 2000,
    elevation: 28,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.48,
    shadowRadius: 18,
  },
  floatingDragRowOverBin: {
    borderColor: 'rgba(239, 68, 68, 0.55)',
    backgroundColor: 'rgba(48, 22, 24, 0.96)',
  },
  dragHandle: {
    width: 28,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reasonTextWrap: {
    flex: 1,
    justifyContent: 'center',
    height: '100%',
  },
  reasonText: {
    fontFamily: Design.fonts.medium,
    fontSize: 14,
    color: '#FCFBFD',
  },
  inlineEditInput: {
    flex: 1,
    fontFamily: Design.fonts.medium,
    fontSize: 14,
    color: '#FCFBFD',
    paddingVertical: 4,
    paddingHorizontal: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 8,
  },
  addArea: {
    alignItems: 'flex-start',
  },
  plusOnlyBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.055)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  expandedInputRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    height: 44,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.055)',
    paddingHorizontal: 14,
    color: '#FCFBFD',
    fontSize: 14,
    fontFamily: Design.fonts.regular,
  },
  confirmAddBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#FCFBFD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmAddBtnDisabled: {
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  resetBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  doneBtn: {
    paddingVertical: 10,
    paddingHorizontal: 22,
    borderRadius: 14,
    backgroundColor: '#FCFBFD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBtnText: {
    fontFamily: Design.fonts.semibold,
    fontSize: 14,
    color: '#080707',
  },
  redBinWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  redBinWrapActive: {
    backgroundColor: 'rgba(239, 68, 68, 0.26)',
    borderColor: 'rgba(239, 68, 68, 0.55)',
  },
  binIconBox: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  binLidLayer: {
    position: 'absolute',
    top: 1,
    left: 1,
  },
  binBodyLayer: {
    position: 'absolute',
    top: 6,
    left: 1,
  },
});
