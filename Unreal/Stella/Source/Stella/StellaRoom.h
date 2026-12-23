#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/Actor.h"
#include "Blueprint/UserWidget.h"
#include "StellaAppearanceComponent.h"
#include "StellaCharmComponent.h"
#include "StellaRoom.generated.h"

UCLASS(Blueprintable)
class STELLA_API AStellaModel : public AActor
{
    GENERATED_BODY()
public:
    AStellaModel();
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category="Stella") TObjectPtr<USkeletalMeshComponent> BodyMesh;
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category="Stella") TObjectPtr<USkeletalMeshComponent> HeadMesh;
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category="Stella") TObjectPtr<class USpotLightComponent> Rim;
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category="Stella") TObjectPtr<UStellaAppearanceComponent> Appearance;
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category="Charm") TObjectPtr<class USceneComponent> CharmAnchor;
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category="Charm") TObjectPtr<UStaticMeshComponent> CharmMesh;
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category="Charm") TObjectPtr<UStellaCharmComponent> Charms;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Charm") int32 RisingSign = -1;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Charm") FName InitialCharm;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Stella") FStellaInventory InitialInventory;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Stella") FName InitialVariant;
    virtual void BeginPlay() override;
};

UCLASS()
class STELLA_API UStellaWardrobe : public UUserWidget
{
    GENERATED_BODY()
public:
    UFUNCTION(BlueprintCallable, Category="Stella") void ShowInventory(UStellaAppearanceComponent* Model);
    UPROPERTY(BlueprintReadOnly, Category="Stella") TObjectPtr<UStellaAppearanceComponent> Appearance;
    UFUNCTION(BlueprintCallable, Category="Charm") void ShowCharms(UStellaCharmComponent* Model);
    virtual TSharedRef<SWidget> RebuildWidget() override;
    virtual void ReleaseSlateResources(bool bReleaseChildren) override;
private:
    UPROPERTY(Transient) TObjectPtr<UStellaCharmComponent> Charms;
    bool bCharmTab=false;
    bool bRobeTab=false;
    TSharedPtr<class SVerticalBox> List;
    FText Notice;
    void Refresh();
    UFUNCTION() void Result(FName ID, bool Success);
    UFUNCTION() void CharmResult(FName ID, bool Success);
};

UCLASS()
class STELLA_API AStellaGameMode : public AGameModeBase
{
    GENERATED_BODY()
public:
    AStellaGameMode();
    virtual void BeginPlay() override;
};
