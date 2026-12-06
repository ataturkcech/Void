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
        int limit = Math.max(1, maxNodes);
        // First pass: BFS to select up to `limit` nodes evenly across top-level containers
        return copyBfs(root, limit);
    }

    private static final class PendingNode {
        final AccessibilityNodeInfo info;
        final List<NodeSnapshot> parentList;
        final String viewId;
        final String desc;
        final String text;
        final String hint;
        final String cls;
        final boolean clickable;
        final boolean editable;
        final boolean scrollable;
        final boolean selected;
        final boolean checked;
        final boolean visibleToUser;
        final Rect bounds;
        final List<NodeSnapshot> children = new ArrayList<>();

        PendingNode(AccessibilityNodeInfo info, List<NodeSnapshot> parentList) {
            this.info = info;
            this.parentList = parentList;
            this.bounds = new Rect();
            try { info.getBoundsInScreen(this.bounds); } catch (Throwable ignored) {}
            String h = "";
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                CharSequence hc = info.getHintText();
                if (hc != null) h = hc.toString();
            }
            this.viewId = charSeqToString(info.getViewIdResourceName());
            this.desc = charSeqToString(info.getContentDescription());
            this.text = charSeqToString(info.getText());
            this.hint = h;
            this.cls = charSeqToString(info.getClassName());
            this.clickable = info.isClickable();
            this.editable = info.isEditable();
            this.scrollable = info.isScrollable();
            this.selected = info.isSelected();
            this.checked = info.isChecked();
            this.visibleToUser = info.isVisibleToUser();
        }

        NodeSnapshot toSnapshot() {
            return new NodeSnapshot(
                    viewId, desc, text, hint, cls,
                    clickable, editable, scrollable, selected, checked, visibleToUser,
                    bounds.left, bounds.top, bounds.right, bounds.bottom, children
            );
        }
    }

    private static NodeSnapshot copyBfs(AccessibilityNodeInfo root, int limit) {
        ArrayDeque<PendingNode> queue = new ArrayDeque<>();
        List<PendingNode> all = new ArrayList<>();
        PendingNode rootPending = new PendingNode(root, null);
        queue.add(rootPending);
        all.add(rootPending);

        while (!queue.isEmpty() && all.size() < limit) {
            PendingNode current = queue.poll();
            if (current == null) continue;
            int childCount = Math.min(current.info.getChildCount(), 24);
            for (int i = 0; i < childCount && all.size() < limit; i++) {
                AccessibilityNodeInfo child = current.info.getChild(i);
                if (child != null) {
                    if (!child.isVisibleToUser()) {
                        try { child.recycle(); } catch (Throwable ignored) {}
                        continue;
                    }
                    PendingNode childPending = new PendingNode(child, current.children);
                    queue.add(childPending);
                    all.add(childPending);
                }
            }
        }

        // Build bottom-up so each parent's `children` list is populated before wrapping
        for (int i = all.size() - 1; i >= 0; i--) {
            PendingNode p = all.get(i);
            NodeSnapshot snap = p.toSnapshot();
            if (p.parentList != null) {
                p.parentList.add(0, snap);
            }
            if (i > 0) {
                try { p.info.recycle(); } catch (Throwable ignored) {}
            }
            if (i == 0) {
                return snap;
            }
        }
        return null;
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
