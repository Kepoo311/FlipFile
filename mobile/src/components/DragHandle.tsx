import { useRef, type ReactNode } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';

type DragHandleProps = {
  label: string;
  color: string;
  disabled?: boolean;
  onStart: () => void;
  onMove: (pageY: number) => void;
  onEnd: (pageY: number, canceled: boolean) => void;
};

/**
 * Pegangan seret untuk mengubah urutan file di Android. Memakai PanResponder
 * bawaan React Native (tanpa library gesture baru) dan hanya menangkap sentuhan
 * di area pegangan agar tombol lain di baris tetap bisa ditekan.
 */
export function DragHandle({
  label,
  color,
  disabled = false,
  onStart,
  onMove,
  onEnd,
}: DragHandleProps): ReactNode {
  const handlers = useRef({ onStart, onMove, onEnd });
  handlers.current = { onStart, onMove, onEnd };

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => handlers.current.onStart(),
      onPanResponderMove: (_event, gesture) => handlers.current.onMove(gesture.moveY),
      onPanResponderRelease: (_event, gesture) => handlers.current.onEnd(gesture.moveY, false),
      onPanResponderTerminate: (_event, gesture) => handlers.current.onEnd(gesture.moveY, true),
    }),
  ).current;

  return (
    <View
      {...(disabled ? {} : responder.panHandlers)}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityHint="Seret ke atas atau ke bawah untuk mengubah urutan"
      style={[styles.handle, { opacity: disabled ? 0.4 : 1 }]}
    >
      <View style={styles.column}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <View style={[styles.dot, { backgroundColor: color }]} />
        <View style={[styles.dot, { backgroundColor: color }]} />
      </View>
      <View style={styles.column}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <View style={[styles.dot, { backgroundColor: color }]} />
        <View style={[styles.dot, { backgroundColor: color }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  handle: {
    minHeight: 44,
    minWidth: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  column: {
    gap: 3,
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    opacity: 0.7,
  },
});
