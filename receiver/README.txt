ParcelGuard receiver for Windows x64

1. Extract this ZIP on the PC. Run ParcelGuard.exe from the extracted folder.
   This standalone build is unsigned. Windows may show a warning. Follow
   your organization's software policy. No administrator account is needed
   to run it. If prompted for firewall access, choose Private networks only.
2. Leave the console open. A browser tab on this PC displays the pairing QR.
   If the tab does not open, use the 127.0.0.1 link printed in the console.
3. Use the same trusted Wi-Fi on the phone and PC. Guest networks may isolate
   devices. If several addresses appear, use the one for the Wi-Fi adapter.
4. On your phone, use the installed ParcelGuard app that holds your records.
   Update online once at https://xyrielperez.github.io/HV_Monitoring/update.html
   before using the feature. Wait for Ready offline. Keep the app open.
5. Tap Export & Upload to PC. Scan the QR displayed on the PC or enter its
   address and pairing code. Confirm the address and tap Upload all parcels.
   Allow local network access if prompted. The entire current register is
   included, even if a search or filter is active. Demo mode sends demo data.
6. Wait for confirmation and check the PC console. In Windows File Explorer
   enter %USERPROFILE%\HV Monitoring in the address bar. Each dated snapshot
   contains Uploaded-YYYY-MM-DD_HH-MM-SS_PHT.zip and extracted waybill
   folders. The receiver uses the PC clock in Philippine time. Uploads.txt
   records each successful upload, including repeats of the same ZIP.
   Identical ZIPs reuse the original snapshot and its filename. Free space for both the ZIP and extracted files is needed.
   The phone keeps its records. ZIP and extracted copies are unencrypted
   on disk. Keep the PC account and folder private.
7. Close the console to stop receiving and invalidate the session code.
   Pair again next time. Keep the QR and code private, and do not forward
   port 8765 to the internet.

If the browser blocks direct local transfers, save the encrypted .pg file
from the upload panel. While the same receiver is running, enter the displayed
http://PC-IP:8765/ address in the phone browser. Choose the .pg file and tap
Upload. Verify the saved folder on the PC. Never enter the pairing code on
that HTTP page or send it your original ZIP. A .pg file only works in the
session that created it. Repeat the export after restarting the PC app.

Requires private IPv4 and TCP port 8765. The receiver accepts uploads only
from its local subnet. No internet connection is needed for transfer after
setup. The current ZIP exporter supports less than 4 GB and 65,535 entries.
Keep original evidence until you have checked the backup.
