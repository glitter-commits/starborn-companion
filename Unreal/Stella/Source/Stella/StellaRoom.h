#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/Actor.h"
#include "Blueprint/UserWidget.h"
#include "StellaAppearanceComponent.h"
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
    virtual TSharedRef<SWidget> RebuildWidget() override;
    virtual void ReleaseSlateResources(bool bReleaseChildren) override;
private:
    TSharedPtr<class SVerticalBox> List;
    FText Notice;
    void Refresh();
    UFUNCTION() void Result(FName ID, bool Success);
};

UCLASS()
class STELLA_API AStellaGameMode : public AGameModeBase
{
    GENERATED_BODY()
public:
    AStellaGameMode();
    virtual void BeginPlay() override;
};
