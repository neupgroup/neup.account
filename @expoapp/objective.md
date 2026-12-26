What we're trying to do in this application, also the desktop app.

this is a app by Neup.Group, name of the app is "Neup" and inside the app, on opening it shall say as "Neup.Home"

there will be multiple things in this app, but one of the main thing is going to be like this:


1. bluetooth devices sharing and cross switching the devices across the devices.

Device A (Android)
Already connected to Bluetooth mouse
->
Your sharing application
Transfers input or peripheral functionality by transferring the pairing code and disconnecting via the internet.
->
Device B (iOS / macOS / Android)
Receives mouse input

something like this, Google pixel has been connected to a mouse, connected via the app.
then what we do next is, we request to connect to that devices.
on getting this, we save this request on the database,
the other devices gets these information regularly,
and once the other device gets that the device wants to use the device, they disconnect the device using our app,
the other device already has the pairing code to connect which will be later save in db to connect to the device.

that way we can ensure that the devices are shared.



case 2.
wifi sharing.

we shall share the wifi from one device to another, on mac this is already done. we want to do this cross platform by saving the passwords on database and sharing it cross devices by using the password.
