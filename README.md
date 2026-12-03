# GAME551-Fall2026

**OVERVIEW**

This is a very basic AR voxel building program inspired by Minecraft Earth. The program features six single color block types and a small 5x5x5 world to build in. There is no saving; all builds will be lost upon reloading the page.

This project was created using THREE.js as well as the Mesquite Mocap AR Button and XR Estimated Light. JQuery is also used for default world data loading.



**INSTRUCTIONS**

When you first boot up the game you will be prompted with two options: XR mode and Desktop mode.
- If you are on a mobile device/browser that supports augmented reality, use XR mode.
- If you are on a desktop or laptop, use Desktop mode.



**XR MODE**

When you first enter XR mode there are two buttons:
- The "Full Scale" button lets you toggle between full and mini scale. Full scale blocks are roughly 1m while mini scale blocks are roughly 0.1m. The text on the button indicates the current mode.
- The "START AR" button begins augmented reality gameplay. Make sure your camera can see your surroundings!

When you first start AR, you will still have the opportunity to change scale. While scanning your surroundings with your phone's camera you should eventually see a white ring appear in front of you. This indicates where you will place the voxel world. Tap anywhere on the screen to place the world and begin building (this will also lock in your chosen scale).

When building, you can break or place blocks or reset the 5x5x5 world. Tap on a block to break it or place a new block off of it. You can also build off of the white baseplate. The buttons along the top of the screen allow you to switch between breaking blocks or placing blocks of various colors, as well as reseting the voxel world to default.

The "STOP AR" button near the bottom of the screen returns you to the XR mode starting screen and allows you to change scale or replace the world if you so desire. This WILL reset the world too.



**DESKTOP MODE**

When you select Desktop mode, you will be taken directly into gameplay. Blocks can be placed or broken via clicking, and you can switch between breaking blocks or placing blocks of different colors via the buttons along the top of the screen. There is also a button to reset the voxel world.

You can move the player camera with these controls:
- W - Forward
- S - Backward
- A - Left
- D - Right
- Z - Down
- C - Up
- Q - Turn Left
- E - Turn Right