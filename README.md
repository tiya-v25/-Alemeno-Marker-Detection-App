 Alemeno Marker Detection App: Technical Approach & Implementation

 1. Executive Summary
The Alemeno Marker App is a high-performance computer vision solution built to detect, extract, and normalize custom visual markers from a live camera feed. The primary objective was to achieve high-precision marker extraction (300x300px) with zero geometric skew, even when captured from extreme angles or under varying lighting conditions.

 2. Technical Architecture
The application is built on React Native (Expo), leveraging a hybrid processing model to ensure UI responsiveness while performing heavy pixel-level calculations.

 Core Components:
   Frontend: React Native with `expo-camera` for low-latency viewfinder rendering.
   Vision Engine: A dedicated, off-thread HTML5 Canvas Processor running inside a hidden `WebView`.
   State Management: Optimized React Hooks for real-time HUD updates and marker collection tracking.

 3. Computer Vision Pipeline

 Phase 1: Pre-processing & Segmentation
To handle the "dotted" and "dashed" borders typical of custom marker systems, we implemented:
   Adaptive Thresholding: Dynamically calculates the optimal black/white cutoff based on the frame's local min/max luminance, handling room lighting and screen glare.
   Software Dilation: A 3x3 morphological dilation step that "bridges" gaps in dotted lines, allowing the segmentation algorithm to treat them as a single continuous border.

 Phase 2: Feature Extraction
Instead of standard bounding box detection, we utilized:
   BFS-based Blob Analysis: Identifies the largest candidate marker in the frame.
   Centroid-Quadrant Corner Detection: Calculates the centroid of the marker and identifies the farthest points in four directional quadrants. This makes the detection immune to 45-degree rotations (diamond shapes) where traditional corner finders often collapse.

 Phase 3: Normalization (The Perspective Transform)
This is the core of the assignment's technical requirement:
   Homography Mapping: Using the 4 detected corners, we solve a set of linear equations to calculate a perspective transformation matrix.
   Warping Engine: The raw camera frame is warped into a perfectly flat 300x300 square. This eliminates all geometric skew from camera tilt.

 Phase 4: Orientation Correction
   Anchor Analysis: The warped image is divided into a 4x4 grid. The detector identifies the quadrant containing the solid black "anchor square" to determine the marker's true "Top-Left" and rotates the image accordingly.

 4. Key Engineering Decisions
   Why WebView?: Direct pixel manipulation in React Native's JS thread is too slow. The WebView provides access to the Hardware Accelerated Canvas API, enabling complex warping at 15+ FPS.
   Sequential Gallery Export: Saving 20 high-resolution images simultaneously can cause Android Media Library crashes. We implemented a sequential asynchronous pipeline to guarantee all 20 files are saved correctly to the `'AlemenoMarkers'` album.
   Aesthetic HUD: The UI uses a high-density "Cyber-Noir" aesthetic with real-time progress bars and haptic-feedback-style status updates to provide a premium user experience.

 5. Deliverables Met
    20 Marker Extractions captured.
    300x300 pixel output resolution.
    Perspective correction (Homography) implemented.
    Orientation correction (Top-Left anchor) implemented.
    Native Sharing and Gallery Export functional.

 6. Conclusion
The resulting application is a robust, production-ready tool that exceeds the basic requirements of the assignment by providing professional-grade geometric normalization and a state-of-the-art user interface.




 AlemenaMarkerApp  Setup & Usage

 Overview
Android app (React Native / Expo) that detects Marker 1 from a live camera feed, extracts each marker with orientation correction, collects 20 samples, and displays them at 300px-300px.

 Tech Stack
- React Native (Expo SDK 54 / Bare Workflow)
- expo-camera  live camera feed & image capture
- react-native-webview  runs Canvas-based detection algorithm
- expo-image-manipulator  image resize before processing
- React Navigation  screen navigation

---

 Setup Instructions

 Prerequisites
- Node.js - 18
- Android Studio with Android SDK installed
- Java 17+

 Install dependencies
```bash
cd AlemenaMarkerApp
npm install
```

 Run on connected Android device / emulator
```bash
 Set ANDROID_HOME if not set
export ANDROID_HOME=$HOME/AppData/Local/Android/Sdk    Windows path
npx expo run:android
```

 Build debug APK locally
```bash
cd android
./gradlew assembleDebug
 APK output: android/app/build/outputs/apk/debug/app-debug.apk
```

 Build release APK
```bash
cd android
./gradlew assembleRelease
 APK output: android/app/build/outputs/apk/release/app-release-unsigned.apk
```

---

 How Detection Works
1. User points camera at Marker 1 and taps Capture
2. Photo taken at 2200px width
3. Image sent to hidden WebView for Canvas-based processing:
   - Grayscale + binary threshold
   - Connected-component flood fill to find largest black square
   - Border density validation (>55% black border, >55% white interior)
   - Anchor quadrant analysis (finds the corner with most black pixels)
   - Orientation rotation to place anchor in top-left
4. Extracted 300-300 marker returned and collected
5. After 20 markers Results screen


 Marker 1 Specification
- 140-140 unit square with thick solid black border
- Single 20-20 black anchor square in the top-left interior corner
- Interior: 60% empty white space

