//=============================================================================
// TSCHPlayerInput - client-only PlayerInput loaded via User.ini InputClass.
// Spawned only on the local viewport. Registers TSCHInteraction once.
//=============================================================================
class TSCHPlayerInput extends PlayerInput within PlayerController
	config(User)
	transient;

var bool bTriedRegister;

event PlayerInput(float DeltaTime)
{
	Super.PlayerInput(DeltaTime);
	EnsureHapticsInteraction();
}

function EnsureHapticsInteraction()
{
	local int i;
	local Interaction Added;

	if (Player == None || Player.InteractionMaster == None)
		return;

	for (i = 0; i < Player.LocalInteractions.Length; i++)
	{
		if (TSCHInteraction(Player.LocalInteractions[i]) != None)
		{
			bTriedRegister = true;
			return;
		}
	}

	Added = Player.InteractionMaster.AddInteraction("TSCHaptics_UT2004.TSCHInteraction", Player);
	if (Added != None)
		bTriedRegister = true;
}

defaultproperties
{
	bTriedRegister=false
}
