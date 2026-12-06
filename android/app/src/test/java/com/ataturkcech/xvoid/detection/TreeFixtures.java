package com.ataturkcech.xvoid.detection;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/**
 * Recorded accessibility node-tree fixtures for unit testing the classifier and pipeline.
 */
public final class TreeFixtures {

    private TreeFixtures() {}

    public static NodeSnapshot node(
            String viewId,
            String desc,
            String text,
            String hint,
            String cls,
            boolean editable,
            boolean scrollable,
            boolean selected,
            int left, int top, int right, int bottom,
            List<NodeSnapshot> children
    ) {
        return new NodeSnapshot(
                viewId, desc, text, hint, cls,
                false, editable, scrollable, selected, false, true,
                left, top, right, bottom, children
        );
    }

    public static NodeSnapshot instagramHomeFeed() {
        NodeSnapshot homeTab = node("com.instagram.android:id/tab_home", "Home", "Home", "", "android.widget.FrameLayout", false, false, true, 0, 2200, 216, 2400, null);
        NodeSnapshot reelsTab = node("com.instagram.android:id/clips_tab", "Reels", "Reels", "", "android.widget.FrameLayout", false, false, false, 648, 2200, 864, 2400, null);
        NodeSnapshot feedList = node("com.instagram.android:id/main_feed_recycler_view", "", "", "", "androidx.recyclerview.widget.RecyclerView", false, true, false, 0, 200, 1080, 2200, Arrays.asList(
                node("com.instagram.android:id/story_tray", "", "", "", "androidx.recyclerview.widget.RecyclerView", false, true, false, 0, 200, 1080, 450, null),
                node("com.instagram.android:id/feed_post", "", "", "", "android.widget.LinearLayout", false, false, false, 0, 450, 1080, 1400, null)
        ));
        return node("com.instagram.android:id/root", "", "", "", "android.widget.FrameLayout", false, false, false, 0, 0, 1080, 2400, Arrays.asList(feedList, homeTab, reelsTab));
    }

    public static NodeSnapshot instagramDmThread(boolean withSentVideo) {
        NodeSnapshot composer = node("com.instagram.android:id/row_thread_composer", "", "", "Message...", "android.widget.EditText", true, false, false, 40, 2200, 900, 2340, null);
        NodeSnapshot videoBubble = withSentVideo
                ? node("com.instagram.android:id/dm_video_player", "Video message", "", "", "android.widget.FrameLayout", false, false, false, 200, 800, 900, 1500, null)
                : node("com.instagram.android:id/dm_text_msg", "", "hey", "", "android.widget.TextView", false, false, false, 200, 800, 600, 900, null);
        NodeSnapshot threadList = node("com.instagram.android:id/direct_thread", "", "", "", "androidx.recyclerview.widget.RecyclerView", false, true, false, 0, 200, 1080, 2180, Collections.singletonList(videoBubble));
        return node("com.instagram.android:id/root", "", "", "", "android.widget.FrameLayout", false, false, false, 0, 0, 1080, 2400, Arrays.asList(threadList, composer));
    }

    public static NodeSnapshot instagramReelsViewer(String itemId, String itemDesc, boolean includeResourceIdSignal) {
        String pagerId = includeResourceIdSignal ? "com.instagram.android:id/clips_viewer_view_pager" : "com.instagram.android:id/v2_obfuscated_pager";
        String itemViewId = includeResourceIdSignal ? "com.instagram.android:id/clips_video_container" : "com.instagram.android:id/v2_item_" + itemId;
        NodeSnapshot videoItem = node(itemViewId, itemDesc, "", "", "android.widget.FrameLayout", false, false, false, 0, 0, 1080, 2200, null);
        NodeSnapshot pager = node(pagerId, "", "", "", "androidx.viewpager2.widget.ViewPager2", false, true, false, 0, 0, 1080, 2200, Collections.singletonList(videoItem));
        NodeSnapshot likeBtn = node("", "Like", "Like", "", "android.widget.ImageView", false, false, false, 950, 1500, 1050, 1600, null);
        NodeSnapshot commentBtn = node("", "Comment", "Comment", "", "android.widget.ImageView", false, false, false, 950, 1650, 1050, 1750, null);
        NodeSnapshot remixBtn = node("", "Remix", "Remix", "", "android.widget.ImageView", false, false, false, 950, 1800, 1050, 1900, null);
        NodeSnapshot reelsTab = node(includeResourceIdSignal ? "com.instagram.android:id/clips_tab" : "com.instagram.android:id/tab_3", "Reels", "Reels", "", "android.widget.FrameLayout", false, false, true, 648, 2200, 864, 2400, null);
        return node("com.instagram.android:id/root", "", "", "", "android.widget.FrameLayout", false, false, false, 0, 0, 1080, 2400, Arrays.asList(pager, likeBtn, commentBtn, remixBtn, reelsTab));
    }

    public static NodeSnapshot instagramReelsCommentsSheetOpen(String itemId) {
        NodeSnapshot viewer = instagramReelsViewer(itemId, "Reel by @creator", true);
        NodeSnapshot commentsList = node("com.instagram.android:id/comment_list", "", "", "", "androidx.recyclerview.widget.RecyclerView", false, true, false, 0, 900, 1080, 2200, null);
        NodeSnapshot commentComposer = node("com.instagram.android:id/comment_composer", "", "", "Add a comment...", "android.widget.EditText", true, false, false, 40, 2220, 960, 2360, null);
        return node("com.instagram.android:id/root", "", "", "", "android.widget.FrameLayout", false, false, false, 0, 0, 1080, 2400, Arrays.asList(viewer, commentsList, commentComposer));
    }

    public static NodeSnapshot instagramProfileGrid() {
        NodeSnapshot profileHeader = node("com.instagram.android:id/profile_header", "", "User Profile", "", "android.widget.LinearLayout", false, false, false, 0, 100, 1080, 600, null);
        NodeSnapshot profileTab = node("com.instagram.android:id/profile_tab", "Profile", "Profile", "", "android.widget.FrameLayout", false, false, true, 864, 2200, 1080, 2400, null);
        NodeSnapshot grid = node("com.instagram.android:id/profile_grid", "", "", "", "androidx.recyclerview.widget.RecyclerView", false, true, false, 0, 600, 1080, 2200, Arrays.asList(
                node("grid_1", "Reel 1", "", "", "android.widget.ImageView", false, false, false, 0, 600, 360, 1000, null),
                node("grid_2", "Reel 2", "", "", "android.widget.ImageView", false, false, false, 360, 600, 720, 1000, null)
        ));
        return node("com.instagram.android:id/root", "", "", "", "android.widget.FrameLayout", false, false, false, 0, 0, 1080, 2400, Arrays.asList(profileHeader, grid, profileTab));
    }

    public static NodeSnapshot youtubeHomeWithShortsShelf() {
        NodeSnapshot homeTab = node("com.google.android.youtube:id/tab_home", "Home", "Home", "", "android.widget.LinearLayout", false, false, true, 0, 2200, 216, 2400, null);
        NodeSnapshot shortsShelf = node("com.google.android.youtube:id/reel_shelf", "", "Shorts", "", "androidx.recyclerview.widget.RecyclerView", false, true, false, 0, 500, 1080, 1050, null);
        NodeSnapshot results = node("com.google.android.youtube:id/results", "", "", "", "androidx.recyclerview.widget.RecyclerView", false, true, false, 0, 200, 1080, 2200, Collections.singletonList(shortsShelf));
        return node("com.google.android.youtube:id/root", "", "", "", "android.widget.FrameLayout", false, false, false, 0, 0, 1080, 2400, Arrays.asList(results, homeTab));
    }

    public static NodeSnapshot youtubeShortsPlayer(String shortDesc) {
        NodeSnapshot videoItem = node("com.google.android.youtube:id/reel_watch_player", shortDesc, "", "", "android.widget.FrameLayout", false, false, false, 0, 0, 1080, 2200, null);
        NodeSnapshot pager = node("com.google.android.youtube:id/reel_recycler", "", "", "", "androidx.recyclerview.widget.RecyclerView", false, true, false, 0, 0, 1080, 2200, Collections.singletonList(videoItem));
        NodeSnapshot shortsTab = node("com.google.android.youtube:id/shorts_tab", "Shorts", "Shorts", "", "android.widget.LinearLayout", false, false, true, 216, 2200, 432, 2400, null);
        NodeSnapshot remixBtn = node("", "Remix", "Remix", "", "android.widget.Button", false, false, false, 950, 1800, 1050, 1900, null);
        return node("com.google.android.youtube:id/root", "", "", "", "android.widget.FrameLayout", false, false, false, 0, 0, 1080, 2400, Arrays.asList(pager, shortsTab, remixBtn));
    }

    public static NodeSnapshot tiktokFeed(boolean isFollowingTab, String videoDesc) {
        NodeSnapshot videoItem = node("com.zhiliaoapp.musically:id/video_item", videoDesc, "", "", "android.widget.FrameLayout", false, false, false, 0, 0, 1080, 2200, null);
        NodeSnapshot pager = node("com.zhiliaoapp.musically:id/vertical_view_pager", "", "", "", "androidx.viewpager.widget.ViewPager", false, true, false, 0, 0, 1080, 2200, Collections.singletonList(videoItem));
        NodeSnapshot forYouTab = node("", "For You", "For You", "", "android.widget.TextView", false, false, !isFollowingTab, 540, 100, 750, 180, null);
        NodeSnapshot followingTab = node("", "Following", "Following", "", "android.widget.TextView", false, false, isFollowingTab, 300, 100, 500, 180, null);
        NodeSnapshot likeBtn = node("com.zhiliaoapp.musically:id/digg_icon", "Like", "", "", "android.widget.ImageView", false, false, false, 950, 1400, 1050, 1500, null);
        NodeSnapshot shareBtn = node("com.zhiliaoapp.musically:id/share_icon", "Share", "", "", "android.widget.ImageView", false, false, false, 950, 1700, 1050, 1800, null);
        return node("com.zhiliaoapp.musically:id/root", "", "", "", "android.widget.FrameLayout", false, false, false, 0, 0, 1080, 2400, Arrays.asList(pager, forYouTab, followingTab, likeBtn, shareBtn));
    }

    public static NodeSnapshot unknownLayoutScreen() {
        NodeSnapshot card1 = node("unknown_id_1", "", "", "", "android.widget.LinearLayout", false, false, false, 0, 200, 1080, 800, null);
        NodeSnapshot card2 = node("unknown_id_2", "", "", "", "android.widget.LinearLayout", false, false, false, 0, 850, 1080, 1450, null);
        NodeSnapshot scroller = node("unknown_scroller", "", "", "", "android.widget.ScrollView", false, true, false, 0, 0, 1080, 2400, Arrays.asList(card1, card2));
        return node("unknown_root", "", "", "", "android.widget.FrameLayout", false, false, false, 0, 0, 1080, 2400, Collections.singletonList(scroller));
    }
}
