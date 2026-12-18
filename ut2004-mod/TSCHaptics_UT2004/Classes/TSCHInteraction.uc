//=============================================================================
// TSCHInteraction - observe local fire / hits / death and emit newline JSON.
// No weapon or PlayerController subclassing. No mutator.
//=============================================================================
class TSCHInteraction extends Interaction;

var TSCHTcpLink Link;
var bool bLinkReady;
var float ReconnectWait;
var float ReconnectDelay;

var Pawn LastPawn;
var Weapon LastWeapon;
var int LastHealth;
var int LastFireCount[2];
var int LastAmmo[2];
var float LastDamageTime[4];
var bool bWasAlive;
var bool bDeathSent;
var bool bHaveWeaponSample;

var array<string> PendingLines;
var int MaxPending;

function Tick(float DeltaTime)
{
	EnsureLink();
	TickReconnect(DeltaTime);
	ObserveLocalPlayer(DeltaTime);
}

event Initialized()
{
	bRequiresTick = true;
	bVisible = false;
	ReconnectDelay = 2.0;
	MaxPending = 32;
}

event NotifyLevelChange()
{
	ResetObservation();
	DestroyLink();
	bLinkReady = false;
	ReconnectWait = 0.25;
}

function ResetObservation()
{
	LastPawn = None;
	LastWeapon = None;
	LastHealth = 0;
	LastFireCount[0] = 0;
	LastFireCount[1] = 0;
	LastAmmo[0] = 0;
	LastAmmo[1] = 0;
	LastDamageTime[0] = 0;
	LastDamageTime[1] = 0;
	LastDamageTime[2] = 0;
	LastDamageTime[3] = 0;
	bWasAlive = false;
	bDeathSent = false;
	bHaveWeaponSample = false;
}

function PlayerController GetLocalPC()
{
	if (ViewportOwner == None)
		return None;
	return PlayerController(ViewportOwner.Actor);
}

function EnsureLink()
{
	local PlayerController PC;

	if (Link != None && !Link.bDeleteMe)
		return;

	PC = GetLocalPC();
	if (PC == None)
		return;

	Link = PC.Spawn(class'TSCHTcpLink');
	if (Link == None)
		return;
	Link.InitLink(self);
	Link.ConnectToDaemon();
	bLinkReady = false;
}

function DestroyLink()
{
	if (Link != None && !Link.bDeleteMe)
	{
		Link.OwnerInteraction = None;
		Link.Close();
		Link.Destroy();
	}
	Link = None;
	bLinkReady = false;
}

function TickReconnect(float DeltaTime)
{
	if (bLinkReady && Link != None && Link.IsConnected())
		return;

	ReconnectWait -= DeltaTime;
	if (ReconnectWait > 0)
		return;

	ReconnectWait = ReconnectDelay;
	EnsureLink();
	if (Link != None && !Link.IsConnected() && !Link.bConnecting)
		Link.ConnectToDaemon();
}

function NotifyLinkOpened()
{
	bLinkReady = true;
	ReconnectWait = 0;
	SendJson("{\"cmd\":\"ut2004_event\",\"event\":\"hello\"}");
	FlushPending();
}

function NotifyLinkClosed()
{
	bLinkReady = false;
	ReconnectWait = ReconnectDelay;
}

function SendJson(string Json)
{
	if (bLinkReady && Link != None && Link.SendJsonLine(Json))
		return;
	QueueLine(Json);
}

function QueueLine(string Json)
{
	if (PendingLines.Length >= MaxPending)
		PendingLines.Remove(0, 1);
	PendingLines[PendingLines.Length] = Json;
}

function FlushPending()
{
	local int i;
	local array<string> Copy;

	if (!bLinkReady || Link == None)
		return;

	Copy = PendingLines;
	PendingLines.Length = 0;
	for (i = 0; i < Copy.Length; i++)
	{
		if (!Link.SendJsonLine(Copy[i]))
			QueueLine(Copy[i]);
	}
}

function string JsonEscape(string In)
{
	local string Out;
	local int i;
	local string C;

	Out = "";
	for (i = 0; i < Len(In); i++)
	{
		C = Mid(In, i, 1);
		if (C == "\\")
			Out = Out $ "\\\\";
		else if (C == "\"")
			Out = Out $ "\\\"";
		else
			Out = Out $ C;
	}
	return Out;
}

function string WeaponClassName(Weapon W)
{
	if (W == None)
		return "unknown";
	return string(W.Class);
}

function ObserveLocalPlayer(float DeltaTime)
{
	local PlayerController PC;
	local Pawn P;
	local int HealthNow;

	PC = GetLocalPC();
	if (PC == None)
		return;

	P = PC.Pawn;
	if (P == None)
	{
		if (bWasAlive && !bDeathSent)
			EmitDeath();
		LastPawn = None;
		LastWeapon = None;
		bHaveWeaponSample = false;
		return;
	}

	if (P != LastPawn)
	{
		LastPawn = P;
		LastWeapon = None;
		bHaveWeaponSample = false;
		LastHealth = P.Health;
		bDeathSent = false;
		bWasAlive = (P.Health > 0);
		SampleHud(PC);
		ObserveWeapon(P);
		return;
	}

	HealthNow = P.Health;
	if (HealthNow > 0)
		bWasAlive = true;

	if (bWasAlive && HealthNow < LastHealth && HealthNow > 0)
		EmitHit(PC, LastHealth - HealthNow);

	if (bWasAlive && HealthNow <= 0 && !bDeathSent)
		EmitDeath();

	LastHealth = HealthNow;
	ObserveWeapon(P);
	SampleHud(PC);
}

function SampleHud(PlayerController PC)
{
	local HudBase Hud;
	local int i;

	Hud = HudBase(PC.myHUD);
	if (Hud == None)
		return;
	for (i = 0; i < 4; i++)
		LastDamageTime[i] = Hud.DamageTime[i];
}

function ObserveWeapon(Pawn P)
{
	local Weapon W;
	local int Mode;
	local int FireNow;
	local int AmmoNow;
	local bool bShot;

	W = P.Weapon;
	if (W == None)
	{
		LastWeapon = None;
		bHaveWeaponSample = false;
		return;
	}

	if (W != LastWeapon || !bHaveWeaponSample)
	{
		LastWeapon = W;
		for (Mode = 0; Mode < 2; Mode++)
		{
			LastAmmo[Mode] = W.AmmoAmount(Mode);
			if (W.GetFireMode(Mode) != None)
				LastFireCount[Mode] = W.GetFireMode(Mode).FireCount;
			else
				LastFireCount[Mode] = 0;
		}
		bHaveWeaponSample = true;
		return;
	}

	for (Mode = 0; Mode < 2; Mode++)
	{
		AmmoNow = W.AmmoAmount(Mode);
		if (W.GetFireMode(Mode) != None)
			FireNow = W.GetFireMode(Mode).FireCount;
		else
			FireNow = LastFireCount[Mode];

		bShot = false;
		if (AmmoNow < LastAmmo[Mode])
			bShot = true;
		if (FireNow > LastFireCount[Mode])
			bShot = true;

		// Require an actual shot. Dry-fire bIsFiring / bFire alone is ignored.
		if (bShot)
			EmitGunFire(WeaponClassName(W));

		LastAmmo[Mode] = AmmoNow;
		LastFireCount[Mode] = FireNow;
	}
}

function EmitGunFire(string WeaponName)
{
	SendJson("{\"cmd\":\"ut2004_event\",\"event\":\"gun_fire\",\"weapon\":\"" $ JsonEscape(WeaponName) $ "\"}");
}

function EmitHit(PlayerController PC, int Damage)
{
	local float Angle;
	local float Intensity;
	local string Json;

	Angle = HitAngle(PC);
	Intensity = FClamp(float(Damage) / 100.0, 0.15, 1.0);
	Json = "{\"cmd\":\"ut2004_event\",\"event\":\"player_hit\",\"angle\":" $ string(Angle)
		$ ",\"intensity\":" $ string(Intensity)
		$ ",\"damage\":" $ string(Damage) $ "}";
	SendJson(Json);
}

function EmitDeath()
{
	bDeathSent = true;
	bWasAlive = false;
	SendJson("{\"cmd\":\"ut2004_event\",\"event\":\"death\"}");
}

function float HitAngle(PlayerController PC)
{
	local HudBase Hud;
	local int i;
	local int Best;
	local float BestScore;
	local float Score;

	Hud = HudBase(PC.myHUD);
	if (Hud == None)
		return 0.0;

	Best = 0;
	BestScore = -1.0;
	for (i = 0; i < 4; i++)
	{
		Score = Hud.DamageTime[i];
		if (Hud.Emphasized[i] == 1)
			Score += 1000.0;
		if (Hud.DamageTime[i] > LastDamageTime[i])
			Score += 50.0;
		if (Score > BestScore)
		{
			BestScore = Score;
			Best = i;
		}
	}

	// HudBase: 0 front/top, 1 back/bottom, 2 right, 3 left.
	if (Best == 1)
		return 180.0;
	if (Best == 2)
		return 270.0;
	if (Best == 3)
		return 90.0;
	return 0.0;
}

defaultproperties
{
	bRequiresTick=True
	bVisible=False
	bActive=False
	ReconnectDelay=2.0
	MaxPending=32
}
