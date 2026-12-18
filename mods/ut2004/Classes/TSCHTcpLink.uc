//=============================================================================
// TSCHTcpLink - localhost TCP client for the TSC vest daemon (port 5050).
// Newline-delimited JSON only. Reconnect is owned by TSCHInteraction.
//=============================================================================
class TSCHTcpLink extends TcpLink;

var TSCHInteraction OwnerInteraction;
var string DaemonHost;
var int DaemonPort;
var bool bConnecting;

function InitLink(TSCHInteraction InOwner)
{
	OwnerInteraction = InOwner;
	DaemonHost = "127.0.0.1";
	DaemonPort = 5050;
	LinkMode = MODE_Text;
	ReceiveMode = RMODE_Event;
}

function ConnectToDaemon()
{
	if (bConnecting || IsConnected())
		return;
	if (LinkState == STATE_Connecting)
		return;
	bConnecting = true;
	Resolve(DaemonHost);
}

event Resolved(IpAddr Addr)
{
	Addr.Port = DaemonPort;
	BindPort();
	LinkMode = MODE_Text;
	ReceiveMode = RMODE_Event;
	if (!Open(Addr))
	{
		bConnecting = false;
		if (OwnerInteraction != None)
			OwnerInteraction.NotifyLinkClosed();
	}
}

event ResolveFailed()
{
	bConnecting = false;
	if (OwnerInteraction != None)
		OwnerInteraction.NotifyLinkClosed();
}

event Opened()
{
	bConnecting = false;
	if (OwnerInteraction != None)
		OwnerInteraction.NotifyLinkOpened();
}

event Closed()
{
	bConnecting = false;
	if (OwnerInteraction != None)
		OwnerInteraction.NotifyLinkClosed();
}

event ReceivedText(string Text)
{
	// Daemon replies are ignored; the UI arms ut2004_start.
}

function bool SendJsonLine(string Json)
{
	if (!IsConnected())
		return false;
	if (Json == "")
		return false;
	SendText(Json $ Chr(10));
	return true;
}

defaultproperties
{
	DaemonHost="127.0.0.1"
	DaemonPort=5050
}
