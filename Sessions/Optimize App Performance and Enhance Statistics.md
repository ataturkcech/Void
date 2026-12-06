# Optimize App Performance and Enhance Statistics

> **Workspace:** c:\Users\ataka\Documents\void1

---

**User**

now we are fixing bugs. firstly our app is too slow, even it is not under presure, fix long load, its too laggy-fix it. and then we need to create in statistics cards some statistics-for example how many times did user in total do not open the blocked app after detox, we can create some archievements, do some creative stuff in statistics card (make the ui same as rest of Void)

**Assistant**

Let me start by exploring the codebase structure to understand the app architecture and identify performance bottlenecks.

Now let me examine the key files that are likely sources of performance issues and statistics components.

Now let me examine more critical files for performance issues and understand the app structure better.

Now let me check the remaining critical files: home screen, AppPickerRow, Screen component, the main tab layout, and package.json.

I've identified the major performance bottlenecks. Let me now update the todo list and start implementing fixes.

Let me start implementing performance fixes. First, I'll add caching to the installed apps service.

Now let me update the `getInstalledApps` function to use the cache:

Now let me optimize the zustand store - debounce achievement/streak checks and prune the unbounded `openAttempts` array:

Now I need to update the implementation inside the store's create function:

Now let me update the onRehydrateStorage to prune old data upon hydration:

---

**User**

after you finish it bound and run it into connected phone

**Assistant**

I'll continue with the remaining optimizations, then build and deploy to your connected phone. Let me finish the Overview screen optimization first.

Now let me reduce the polling frequency in OverviewScreen and use the cached installed apps:

Now I need to add the missing `useRef` import:

Now let me check the design theme and the existing VoidIcon to prepare for the insights page build:

Now I'll build the comprehensive insights page with creative statistics and achievements matching Void's aesthetic:

---

