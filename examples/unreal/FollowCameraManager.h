// Unreal Engine 5.9 camera manager fragment: view target blends and spring arm setup.
// Status: not compiled. Class and property names were checked against the 5.9 API reference.
// Integrate: derive your PlayerCameraManager from this, set it in the PlayerController, and use the setup helper
// from your character constructor. Gameplay Cameras is a separate, plugin-based system; see references/engines.md.
#pragma once

#include "CoreMinimal.h"
#include "Camera/PlayerCameraManager.h"
#include "GameFramework/SpringArmComponent.h"
#include "Camera/CameraComponent.h"
#include "FollowCameraManager.generated.h"

UCLASS()
class AFollowCameraManager : public APlayerCameraManager
{
	GENERATED_BODY()
public:
	/** Blends to a new view target. Test a call made during a blend in your version; see references/engines.md. */
	UFUNCTION(BlueprintCallable, Category = "Camera")
	void SwitchTarget(AActor* NewTarget, float BlendTime)
	{
		FViewTargetTransitionParams Params;
		Params.BlendTime = FMath::Max(0.f, BlendTime);
		Params.BlendFunction = VTBlend_Cubic;
		Params.BlendExp = 2.f;
		// false keeps updating the outgoing view during the blend, so it does not freeze.
		Params.bLockOutgoing = false;
		SetViewTarget(NewTarget, Params);
	}

	/** Spring arm defaults for a third-person pawn. Call from the pawn's constructor after creating both components. */
	static void ConfigureArm(USpringArmComponent* Arm, float ProbeSize)
	{
		Arm->TargetArmLength = 400.f;
		Arm->bUsePawnControlRotation = true;
		Arm->bDoCollisionTest = true;
		Arm->ProbeSize = ProbeSize; // use the near-plane corner distance plus a margin, not the default
		Arm->ProbeChannel = ECC_Camera;
		Arm->bEnableCameraLag = true;
		Arm->CameraLagSpeed = 10.f;
		Arm->CameraLagMaxDistance = 150.f;
		Arm->bUseCameraLagSubstepping = true; // stable lag at low and uneven frame rates
		Arm->CameraLagMaxTimeStep = 1.f / 60.f;
	}
};
