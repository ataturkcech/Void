package com.ataturkcech.xvoid.detection;

import android.graphics.Rect;
import android.os.Build;
import android.view.accessibility.AccessibilityNodeInfo;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/**
 * Pure-Java snapshot of an AccessibilityNodeInfo tree for deterministic classification and JVM unit testing.
 * Held in memory only; never persisted or logged with user text.
 */
public final class NodeSnapshot {
    public final String viewId;
    public final String contentDescription;
    public final String text;
    public final String hintText;
    public final String className;
    public final boolean clickable;
    public final boolean editable;
    public final boolean scrollable;
    public final boolean selected;
    public final boolean checked;
    public final boolean visibleToUser;
    public final int left;
    public final int top;
    public final int right;
    public final int bottom;
    public final List<NodeSnapshot> children;

    public NodeSnapshot(
            String viewId,
            String contentDescription,
            String text,
            String hintText,
            String className,
            boolean clickable,
            boolean editable,
            boolean scrollable,
            boolean selected,
            boolean checked,
            boolean visibleToUser,
            int left,
            int top,
            int right,
            int bottom,
            List<NodeSnapshot> children
    ) {
        this.viewId = safeLower(viewId);
        this.contentDescription = safeLower(contentDescription);
        this.text = safeLower(text);
        this.hintText = safeLower(hintText);
        this.className = safeLower(className);
        this.clickable = clickable;
        this.editable = editable;
        this.scrollable = scrollable;
        this.selected = selected;
        this.checked = checked;
        this.visibleToUser = visibleToUser;
        this.left = left;
        this.top = top;
        this.right = right;
        this.bottom = bottom;
        this.children = children == null ? Collections.emptyList() : Collections.unmodifiableList(children);
    }

    public int width() {
        return Math.max(0, right - left);
    }

    public int height() {
        return Math.max(0, bottom - top);
    }

    public static NodeSnapshot fromAccessibilityNode(AccessibilityNodeInfo root, int maxNodes) {
        if (root == null) return null;
        int[] budget = new int[]{Math.max(1, maxNodes)};
        return copyRecursive(root, budget, true);
    }

    private static NodeSnapshot copyRecursive(AccessibilityNodeInfo node, int[] budget, boolean isRoot) {
        if (node == null || budget[0] <= 0) return null;
        budget[0]--;

        Rect bounds = new Rect();
        try {
            node.getBoundsInScreen(bounds);
        } catch (Throwable ignored) {
        }

        String hint = "";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            CharSequence h = node.getHintText();
            if (h != null) hint = h.toString();
        }

        int childCount = Math.min(node.getChildCount(), 24);
        List<NodeSnapshot> childSnapshots = new ArrayList<>(childCount);
        for (int i = 0; i < childCount && budget[0] > 0; i++) {
            AccessibilityNodeInfo child = node.getChild(i);
            if (child != null) {
                try {
                    NodeSnapshot snap = copyRecursive(child, budget, false);
                    if (snap != null) {
                        childSnapshots.add(snap);
                    }
                } finally {
                    try {
                        child.recycle();
                    } catch (Throwable ignored) {
                    }
                }
            }
        }

        return new NodeSnapshot(
                charSeqToString(node.getViewIdResourceName()),
                charSeqToString(node.getContentDescription()),
                charSeqToString(node.getText()),
                hint,
                charSeqToString(node.getClassName()),
                node.isClickable(),
                node.isEditable(),
                node.isScrollable(),
                node.isSelected(),
                node.isChecked(),
                node.isVisibleToUser(),
                bounds.left,
                bounds.top,
                bounds.right,
                bounds.bottom,
                childSnapshots
        );
    }

    public List<NodeSnapshot> flatten(int maxNodes) {
        List<NodeSnapshot> result = new ArrayList<>();
        ArrayDeque<NodeSnapshot> queue = new ArrayDeque<>();
        queue.add(this);
        while (!queue.isEmpty() && result.size() < maxNodes) {
            NodeSnapshot current = queue.poll();
            if (current == null) continue;
            result.add(current);
            for (NodeSnapshot child : current.children) {
                queue.add(child);
            }
        }
        return result;
    }

    private static String charSeqToString(CharSequence cs) {
        return cs == null ? "" : cs.toString();
    }

    private static String safeLower(String s) {
        return s == null ? "" : s.toLowerCase(Locale.US).trim();
    }
}
